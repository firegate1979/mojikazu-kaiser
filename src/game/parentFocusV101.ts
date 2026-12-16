import type { Question } from '../learning/curriculum';
import type { PilotId } from './pilotProfiles';
import { setProgressTheme, type ProgressLevel } from './progressSettings';
import type { Save } from './save';
import { spatialAttemptId, spatialKinds } from './spatialPractice';
import { gridMapAttemptId } from './gridMapPractice';
import { shareAttemptId } from './sharePractice';
import { storyAttemptId } from './storyPractice';
import { tier2AttemptId } from './tier2Practice';

// Only dedicated, resumable exercises. A mission or a Board can contain the
// same kind, but neither ever consults or consumes this reservation.
export const focusKinds = ['compose','mora',...spatialKinds,'share','gridMap','story','balance','fold'] as const;
export type FocusKind = typeof focusKinds[number];
export type ParentFocus = {
  v: 1; owner: PilotId; kind: FocusKind; lane: 'focus'; level: ProgressLevel;
  /** Attached only when the requested new exercise really starts. */
  attempt?: string;
};

export function canFocus(kind: unknown): kind is FocusKind {
  return focusKinds.some(k => k === kind);
}

export function readParentFocus(raw: unknown, owner?: PilotId): ParentFocus | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  const f = raw as Partial<ParentFocus>;
  const { kind, level, attempt } = f;
  if (f.v !== 1 || (f.owner !== 'ao' && f.owner !== 'riku') || (owner !== undefined && owner !== f.owner) ||
      f.lane !== 'focus' || !canFocus(kind) || (level !== 1 && level !== 2 && level !== 3 && level !== 4)) return;
  if (attempt !== undefined && (typeof attempt !== 'string' || !attempt.startsWith(kind + ':') ||
      !/^[1-9a-z][0-9a-z]{0,15}$/.test(attempt.slice(kind.length + 1)))) return;
  return { v:1, owner:f.owner, kind, lane:'focus', level, ...(attempt ? {attempt} : {}) };
}

function cursor(s: Save, kind: FocusKind) {
  switch (kind) {
    case 'compose': case 'mora': {
      const r = s.cognitiveRun?.kind === kind ? s.cognitiveRun : s.cognitiveResume;
      return r?.kind === kind ? {id:r.id, forced:r.forcedLevel, done:r.mode === 'answered', redo:r.mode === 'redo'} : undefined;
    }
    case 'bridge': case 'turntable': case 'cargo': case 'camera': {
      const e = s.spatialExercises?.[kind];
      return e && {id:spatialAttemptId(kind,e), forced:e.forced, done:e.answered, pending:e.pending};
    }
    case 'balance': case 'fold': {
      const e = s[`${kind}Exercise`];
      return e && {id:tier2AttemptId(kind,e), forced:e.forced, done:e.answered, pending:e.pending};
    }
    case 'share': case 'gridMap': case 'story': {
      const e = s[`${kind}Exercise`];
      const id = kind === 'share' && s.shareExercise ? shareAttemptId(s.shareExercise)
        : kind === 'gridMap' && s.gridMapExercise ? gridMapAttemptId(s.gridMapExercise)
        : kind === 'story' && s.storyExercise ? storyAttemptId(s.storyExercise) : undefined;
      return e && id ? {id, forced:e.forced, done:e.answered, pending:e.pending} : undefined;
    }
  }
}

export function readFocus(save: Save, owner: PilotId): ParentFocus | undefined {
  const f = readParentFocus(save.parentFocusV101, owner);
  if (!f?.attempt) return f;
  // An older version may have moved past this trial. Never bind a stale
  // reservation to the next question or a different child's exercise.
  const e = cursor(save,f.kind);
  return e && e.id === f.attempt && e.forced === f.level && !e.done && !e.redo ? f : undefined;
}

export function reserveFocus(save: Save, owner: PilotId, kind: Question['kind'], level: ProgressLevel): Save {
  if (save.journeyReadOnly || (save.journeyV1 && save.journeyV1.owner !== owner) || readFocus(save,owner)?.attempt) return save;
  const focus = readParentFocus({v:1,owner,kind,lane:'focus',level},owner);
  return focus ? {...save,parentFocusV101:focus} : save;
}

export function cancelFocus(save: Save, owner: PilotId): Save {
  const f = readFocus(save,owner);
  return f && !f.attempt && !save.journeyReadOnly ? {...save,parentFocusV101:undefined} : save;
}

/** Scope the requested difficulty to the generator call. Never persist
 * temporary settings or run them through the Board's settings sync.
 * Existing pending answers finish normally; an unfinished exercise resumes,
 * and only a new, accepted cursor can claim the request. */
export function withPracticeFocus(save: Save, owner: PilotId, kind: FocusKind, startOrNext: (s:Save)=>Save): Save {
  const f = readFocus(save,owner);
  if (!f || f.kind !== kind || save.journeyReadOnly) return startOrNext(save);
  const prior = cursor(save,kind);
  const level = prior && !prior.done ? prior.forced : f.level;
  const scoped = {...save,progressSettings:setProgressTheme(save.progressSettings,kind,level)};
  const changed = startOrNext(scoped);
  if (changed === scoped) return save;
  const next = {...changed,progressSettings:save.progressSettings};
  const trial = cursor(next,kind);
  if (!trial || trial.done || trial.redo || trial.pending || trial.id === prior?.id || trial.forced !== f.level || f.attempt) return next;
  return {...next,parentFocusV101:{...f,attempt:trial.id}};
}

/** The original practice cursors update legacy windows on reveal (not on
 * latch). These windows seed Auto before the engine has its own evidence.
 * Preserve them for a one-shot exercise, even across a crash after latch.
 * Keep the authoritative daily allowance, answered cursor and analytics. */
export function settlePracticeFocus(before:Save, next:Save, owner:PilotId):Save {
  if (before===next || !before.parentFocusV101?.attempt) return next;
  const f=readFocus(before,owner);
  if (!f?.attempt) return next;
  const after=cursor(next,f.kind);
  if (!after?.done || after.id!==f.attempt) return next;
  const settled={...next,parentFocusV101:undefined};
  switch(f.kind) {
    case 'compose': case 'mora': return {...settled,cognitiveProgress:before.cognitiveProgress};
    case 'bridge': case 'turntable': case 'cargo': case 'camera': return {...settled,spatialScores:before.spatialScores};
    default: {
      const field=`${f.kind}Progress` as const;
      return {...settled,[field]:before[field]};
    }
  }
}
