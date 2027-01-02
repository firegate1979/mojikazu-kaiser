import { readTitan, type TitanV1 } from './titan';
import { foundationMode, foundationNumber, readFoundation } from '../learning/foundation';
import {readKotoba, type KotobaV1} from '../learning/kotoba';
import { readEnergyCheckReceipt, type EnergyCheckReceipt } from '../cog/energyCheck';
import type { FoundationV1 } from '../learning/foundation';
import {boardFoundationId,boardStudySession,freezeFoundation} from './foundationSlots';
import { restartTeens, calibrateLearning, dropAttempt, readLearningEngine, learningOffer, recentFacts, type LearningEngineV1 } from '../learning/learningEngine';
import { readWanted, type WantedProgress } from './wanted';
import { boardStudyQuestion, readBoardStudy, studyOffer, studySeed, type BoardStudy } from './studyV90';
import { freshestOpening } from '../learning/adaptiveQuestions';
import { dotFigures, recordDots } from '../learning/dots';
import { tangramPuzzles, recordTangram } from '../learning/tangram';
import type { DotsRecord, TangramRecord } from '../learning/brainTypes';
import { dayKey, isStage, visit, type StageId } from './stages';
import type { PilotId } from './pilotProfiles';
import { arenaFor, worlds, type WorldId } from './worlds';
import { acknowledgeGate, consistentJourney, depart, migrateIdleJourney, readJourney, readRide, settleJourney, type JourneyTour, type JourneyRide, type JourneyV1, type PendingGate } from './journeyV1';
import { adaptiveBoardKinds, brainKey, brainKinds, composeVisit, createBoardV3Deck, createSugorokuDeck, isBoardKind, isBrain, kana, starterKana, type BoardKinds, type BoardSpatialVersion, type BrainKind, type Profile, type Question } from '../learning/curriculum';
import { createCompose } from '../learning/compose';
import { cards, bossCard, station, type Station } from './routes';
export { cards } from './routes';
import { drawCapsule, type CapsuleDrop, type PartStars, type SetPity } from './gacha';
import { categories, partCatalog, partKey, type Category, type Robot } from './parts';
import { awakenedSet, recommendedSet, sets, type Series } from './sets';
export { parts, type Category, type Robot } from './parts';
import { BOARD_SLOT_IDS, boardReducer, currentBoardChallenge, diceOrigin, newBoard, newEventBoard, readBoard, type BoardSlotId, type BoardState } from './sugoroku';
import {
  cleanCognitiveProgress, cognitiveGames, isCognitive, isCognitiveKind, progressFor,
  readCognitiveDeck, recordCognitive, type CognitiveAnswer, type CognitiveDeck,
  type CognitiveKind, type CognitiveProgress, type CognitiveQuestion,
} from '../learning/cognitive';
import type { Lv4 } from '../learning/brainTypes';
import { readMazeProgress, type MazeProgress } from '../learning/maze';
import { isSpatial, type SpatialKind } from '../learning/spatial';
import {PROGRESS_THEMES, progressLevel, questionSettings, readProgressSettings, routeLimit, type ProgressSettings} from './progressSettings';
import {cleanSpatialInput, newSpatialExercise, readSpatialExercises, readSpatialScores, recordSpatial,
  spatialAttemptId, spatialAutoLevel, spatialKinds, spatialQuestionFor, type SpatialExercises, type SpatialInput, type SpatialScores} from './spatialPractice';


import {
  cleanShareInput,newShareExercise,readShareExercise,readShareObservations,recordShareObservation,shareAttemptId,
  shareAutoLevel,shareInputSolved,shareQuestionFor,type ShareExercise,type ShareInput,type ShareObservations,
} from './sharePractice';
import {cleanGridMapInput,gridMapAttemptId,gridMapAutoLevel,gridMapInputSolved,gridMapQuestionFor,
  newGridMapExercise,readGridMapExercise,readGridMapObservations,recordGridMapObservation,
  type GridMapExercise,type GridMapInput,type GridMapObservations} from './gridMapPractice';
import {cleanStoryInput,storyAttemptId,storyAutoLevel,storyEvidence,storyInputSolved,storyQuestionFor,
  newStoryExercise,readStoryExercise,readStoryObservations,recordStoryObservation,
  type StoryExercise,type StoryInput,type StoryObservations} from './storyPractice';

import {cleanTier2Input,isTier2,tier2AttemptId,tier2AutoLevel,tier2QuestionFor,tier2Solved,newTier2Exercise,readTier2Exercise,
  readTier2Observations,recordTier2Observation,type Tier2Exercise,type Tier2Input,type Tier2Kind,type Tier2Observations} from './tier2Practice';

import { consistentGacha, grantJourneyV100, readAutoGacha, type AutoGachaV100 } from './autoGachaV100';
import { progression, type ProgressionV91 } from './progressionV91';
import { analyticsHasLevelResult, analyticsLevelCounts, readParentAnalyticsBranch, recordParentAnalyticsCompletion, recordParentAnalyticsJourney, type SavedParentAnalytics } from './parentAnalyticsV1';
import { readParentFocus, type ParentFocus } from './parentFocusV101';
import type { BossId, PatrolBoost } from './wanted';
import { patrolQualityTier, newPatrolQuality, readPatrolQuality, pendingPatrolProof, commitPatrolQuality, type PatrolProof, type PatrolQuality } from './patrolQualityV91';
import { chargeGiantQuestion, chargeGiantSugorokuComplete, readGiantEnergy, type GiantEnergy } from './giantTicket';

export type Save = Profile & {
  /** Local generation marker, written atomically with an explicit pilot reset. */
  familyResetV102?:number;
  journeyV1?: JourneyV1;
  /** Runtime guard: never write a partial/unsupported journey back over its original slot. */
  journeyReadOnly?: true;
  progressionV91?: ProgressionV91;
  autoGachaV100?: AutoGachaV100;
  /** Selection is paid once. The presentation can safely resume after a reload. */
  voucherRevealV91?: { serial:number; drop:CapsuleDrop };
  wanted?: WantedProgress;
  learningEngineV1?: LearningEngineV1;
  parentAnalyticsV1?: SavedParentAnalytics;
  /** Set only when capacity prevented recording a confirmed learning change. */
  parentAnalyticsLimitedV1?: true;
  parentFocusV101?: ParentFocus;
  /** Optional label for a parent on this device, separate from the learner's kana name. */
  parentPilotLabel?: string;
  /** Kaiserman transformation energy & ticket ledger (monotone counters for cloud merge). */
  giantEnergy?: GiantEnergy;
  titanV1?: TitanV1;
  energyCheckV1?: EnergyCheckReceipt;
  foundationV1?: FoundationV1;
  kotobaV1?: KotobaV1;
  sugoroku?: SugorokuRun;
  sugorokuReward?: SugorokuReward;
  stagePick?: {id: StageId; day: string};
  seenStages: StageId[];
  rival?: boolean; distance: number; collected: number[]; tests: number; totalTests: number;
  quick: Record<string, { seen: number; fast: number }>;
  /** ひらめき questions answered and answered on the first try, per game. */
  brainStats: Partial<Record<BrainKind, BrainStat>>;
  cognitiveProgress?: CognitiveProgress;
  /** Previous totals are historical; only the new course contributes to the current promotion window. */
  moraCourse?: 2;
  cognitiveRun?: CognitiveRun;
  /** Switching between the two buttons preserves the other exercise. */
  cognitiveResume?: CognitiveRun;
  cognitiveSerial?: number;
  cognitiveDaily?: number;
  spatialExercises?:SpatialExercises;
  spatialScores?:SpatialScores;
  shareExercise?:ShareExercise;
  shareProgress?:ShareObservations;
  gridMapExercise?:GridMapExercise;
  gridMapProgress?:GridMapObservations;
  storyExercise?:StoryExercise;
  storyProgress?:StoryObservations;
  balanceExercise?:Tier2Exercise;
  balanceProgress?:Tier2Observations;
  foldExercise?:Tier2Exercise;
  foldProgress?:Tier2Observations;
  sound: boolean; voice: boolean; bgmOn: boolean; seOn: boolean; bgm: number; se: number;
  playSettingsVersion: 2;
  limit: 0 | 3 | 5 | 10; day: string; stamps: number; todayRuns: number; plays: number;
  eyeBreak: boolean; featured?: Series['id']; stampDays: number; setPity: SetPity;
  energy: number; capsuleGauge: number; duplicateStreak: number;
  stars: Record<string, PartStars>; reducedFx: boolean; owned: string[]; robot: Robot; cardCount: number;
  /** ⭐ てんつなぎ per figure and 🧩 タングラム per silhouette (v6.8–6.9; old saves load empty). */
  dotsProgress: Record<string, DotsRecord>; tangramProgress: Record<string, TangramRecord>;
};
export type BrainStat = { seen: number; first: number };
type DeckProfile = Pick<Profile, 'known' | 'numbers' | 'read' | 'trace' | 'brain' | 'dotsProgress' | 'tangramProgress' | 'progressSettings'>;
type BoardAnswer = CognitiveAnswer & { proof?:PatrolProof; index: number; charge: 1 | 2 | 4; slips?: number; slotId?: BoardSlotId; legacyMora?: true; kotoba?:true };
export type CognitiveRun = {
  v:1; kind:CognitiveKind; level:Lv4; seed:number; serial:number; index:number; id:string;
  mode:'practice'|'redo'|'answered'; avoid:string[]; forcedLevel?:Lv4; assisted?:boolean; unassessed?:boolean;
  moraVersion?:2; moraStep?:1; moraWrong?:true; moraRetired?:true;
  expandedCompose?:true;
};
export type SugorokuRun = {
  journeyRide?: JourneyRide;
  learningVersion?: 1; study?:BoardStudy; patrolQuality?:PatrolQuality;
  v: 1 | 2; theme: number; seed: number; atDistance: number; atPlay: number;
  profile: DeckProfile; board: BoardState; earned: number; pending?: BoardAnswer;
  cognitiveDeck?: CognitiveDeck;
  cognitiveAssisted?: boolean;
  cognitiveUnassessed?: boolean;
  moraVersion?: 2;
  mazeProgress?: MazeProgress;
  spatialVersion?:BoardSpatialVersion;
  smallStepV133?:true;
  /** Themes already asked, in completedSlots order, when an older Board moved to the shuffled deck. */
  carried?:Question['kind'][];
  scheduledKinds?:Record<BoardSlotId,Question['kind']>;
  spatialAuto?:Partial<Record<SpatialKind|'share'|'gridMap'|'story'|Tier2Kind,Lv4>>;
  shareInput?:ShareInput;
  gridMapInput?:GridMapInput;
  storyInput?:StoryInput;
  tier2Input?:Tier2Input;
  spatialInput?:SpatialInput;
  /** Null removes a previous override after the active question is committed. */
  nextProgressSettings?:ProgressSettings|null;
  turntableAngle?:BoardAngle;
  diceOrigin?: number; // optional presentation only; never changes rewards, movement or questions
};
export type BoardAngle=0|90|180|270;
export const isBoardAngle=(v:unknown):v is BoardAngle=>v===0 || v===90 || v===180 || v===270;
type BoardRewardResult = { fullMovie: boolean; drops: CapsuleDrop[]; ownedBefore: string[]; card: string | null };
export type SugorokuReward = BoardRewardResult & {
  journeyRide?: JourneyRide;
  v: 1; theme: number; atDistance: number; tripDistance: number;
  phase: 'theater' | 'pilot' | 'capsule' | 'patrol-rewards'; capsuleIndex: number;
  /** Set simultaneously with the inventory + single drop. No animation pays. */
  autoId?:string;
  // Historical receipt, not a new currency.
  receipt?:'seen'|'used';
  qualityTier?: 0|1|2; stampBonus?:boolean; boost?:PatrolBoost; wantedBossId?:BossId|0;
  /** One unspent rainbow light, never a quality tier or a workshop credit. */
  rideStar?:true;
};
export const saveKey = 'mojikazu-kaiser:4';
const focuses: Profile['focus'][] = ['patrol', 'numbers', 'read', 'trace', 'brain'];
export const phase3SaveKey = 'mojikazu-kaiser:3';
export const phase2SaveKey = 'mojikazu-kaiser:2';
export const legacySaveKey = 'mojikazu-kaiser:1';
export const initialRobot: Robot = { head: 0, wing: 0, weapon: 0, shield: 0, color: 0, shoulder:0, aura:0, nose:0, livery:0, emblem: '★' };
const initialOwned = categories.flatMap(category =>
  (['shoulder','aura','nose','livery'].includes(category)?[0]:[0,1]).map(index => partKey(category,index)));
const validParts = new Set(partCatalog.map(part => part.key));

const nonnegativeInt = (n?: number) => Number.isFinite(n) ? Math.max(0, Math.floor(n!)) : 0;

export { dayKey } from './stages';
export function newSave(): Save {
  return {
    seenStages: [], distance: 0, collected: [0], tests: 0, totalTests: 0, quick: {}, brainStats: {},
    name: '', known: [...starterKana], focus: 'patrol', numbers: {}, read: {}, trace: {}, brain: {},
    sound: true, voice: true, bgmOn: true, seOn: true, bgm: 0.6, se: 0.8, playSettingsVersion: 2, limit: 0, day: dayKey(), stamps: 0, todayRuns: 0,
    eyeBreak: true, stampDays: 0, setPity: {}, plays: 0, energy: 0, capsuleGauge: 0, duplicateStreak: 0, stars: {}, reducedFx: false, owned: [...initialOwned], robot: { ...initialRobot }, cardCount: 1,
    dotsProgress: {}, tangramProgress: {}, cognitiveProgress:{}, cognitiveDaily:0, moraCourse:2,
  };
}
const clampInt = (n: unknown, max: number) => Math.min(max, nonnegativeInt(typeof n === 'number' ? n : undefined));
/** Keeps only known figures with sane numbers (an edited or corrupted save never breaks the game). */
export function cleanDots(value: unknown): Record<string, DotsRecord> {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, Partial<DotsRecord>>;
  return Object.fromEntries(dotFigures.flatMap(f => {
    const r = raw[f.id];
    if (!r || typeof r !== 'object') return [];
    return [[f.id, { assist: clampInt(r.assist, 2) as DotsRecord['assist'], rank: clampInt(r.rank, 3) as DotsRecord['rank'], plays: nonnegativeInt(r.plays) }]];
  }));
}
export function cleanTangram(value: unknown): Record<string, TangramRecord> {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, Partial<TangramRecord>>;
  return Object.fromEntries(tangramPuzzles.flatMap(p => {
    const r = raw[p.id];
    if (!r || typeof r !== 'object') return [];
    return [[p.id, { stage: clampInt(r.stage, 3) as TangramRecord['stage'], plays: nonnegativeInt(r.plays) }]];
  }));
}
export function sanitizeName(name: string) {
  return [...name.normalize('NFC')].filter(char => /^[ぁ-ゖ]$/.test(char)).slice(0, 12).join('');
}
export function sanitizePilotLabel(value: unknown): string {
  if (typeof value !== 'string') return '';
  const line = value.normalize('NFC').replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/ +/g, ' ').trim();
  return [...line].slice(0, 24).join('').trimEnd();
}
export function withToday(save: Save, day = dayKey()): Save {
  return save.day === day ? save : { ...save, day, stagePick: undefined, stamps: 0, todayRuns: 0, tests: 0, cognitiveDaily:0, featured: undefined };
}
export function readSave(storage: Pick<Storage, 'getItem'> = localStorage, initial = newSave): Save {
  try {
    const current = storage.getItem(saveKey) ?? storage.getItem('mojikazu-kaiser:5') ?? storage.getItem(phase3SaveKey) ?? storage.getItem(phase2SaveKey);
    const value = JSON.parse(current ?? storage.getItem(legacySaveKey) ?? 'null') as (Partial<Omit<Save, 'playSettingsVersion'>> & { playSettingsVersion?: number }) | null;
    if (!value) return initial();
    const defaults = initial();
    // Rendering-only properties (e.g. shine) are never trusted or persisted.
    const robot:Robot = { ...defaults.robot, emblem:value.robot?.emblem??defaults.robot.emblem };
    const name = sanitizeName(typeof value.name === 'string' ? value.name : '');
    const owned = [...new Set([...defaults.owned, ...(Array.isArray(value.owned) ? value.owned.filter(key => validParts.has(key)) : [])])];
    for (const category of categories) {
      const index=value.robot?.[category]??defaults.robot[category]??0;
      robot[category]=Number.isInteger(index)&&owned.includes(partKey(category,index))?index:0;
    }
    if (!emblems(name).includes(robot.emblem)) robot.emblem = '★';
    const collected = Array.isArray(value.collected) ? value.collected :
      Array.from({ length: Math.min(8, value.cardCount ?? 1) }, (_, i) => i);
    const form = awakenedSet(robot);
    if (form && !collected.includes(28 + sets.indexOf(form))) collected.push(28 + sets.indexOf(form));
    const { limit } = value;
    const oldMix = value.playSettingsVersion !== 2 && value.bgm === .35 && value.se === .7;
    const cognitiveProgress=cleanCognitiveProgress(value.cognitiveProgress);
    if (value.moraCourse!==2 && cognitiveProgress.mora) cognitiveProgress.mora.window=[];
    const cognitiveRun=readCognitiveRun(value.cognitiveRun);
    const other=readCognitiveRun(value.cognitiveResume);
    const cognitiveResume=other?.kind!==cognitiveRun?.kind ? other : undefined;
    const volume = (v: number | undefined, fallback: number) =>
      oldMix || typeof v !== 'number' || !Number.isFinite(v) ? fallback : Math.max(0, Math.min(1, v));
    const journeyV1 = readJourney(value.journeyV1, defaults.journeyV1?.owner);
    const privateOwner=defaults.journeyV1?.owner??journeyV1?.owner;
    const parentAnalyticsV1=readParentAnalyticsBranch(value.parentAnalyticsV1,privateOwner);
    const sanitized:Save = withToday({
      ...defaults, ...value, name, robot, owned, journeyV1, journeyReadOnly:undefined,
      wanted:value.wanted===undefined?undefined:readWanted(value.wanted),
      foundationV1:readFoundation(value.foundationV1,privateOwner),
      ...(privateOwner && value.kotobaV1 ? {kotobaV1:readKotoba(value.kotobaV1)} : {}),
      learningEngineV1:calibrateLearning(restartTeens(readLearningEngine(value.learningEngineV1,privateOwner),
        level=>analyticsHasLevelResult(parentAnalyticsV1,'teens',level)),
        (skill,level)=>analyticsLevelCounts(parentAnalyticsV1,skill,level)),
      parentAnalyticsV1,
      parentAnalyticsLimitedV1:privateOwner && value.parentAnalyticsLimitedV1===true?true:undefined,
      parentFocusV101:privateOwner?readParentFocus(value.parentFocusV101,privateOwner):undefined,
      parentPilotLabel: sanitizePilotLabel(value.parentPilotLabel) || undefined,
      giantEnergy: readGiantEnergy(value.giantEnergy),
      titanV1: readTitan(value.titanV1),
      energyCheckV1: readEnergyCheckReceipt(value.energyCheckV1),
      sugoroku: readSugorokuRun(value.sugoroku),
      sugorokuReward: readSugorokuReward(value.sugorokuReward),
      autoGachaV100:readAutoGacha(value.autoGachaV100,owned,defaults.journeyV1?.owner??journeyV1?.owner),
      voucherRevealV91: undefined,
      cognitiveRun, cognitiveResume, cognitiveProgress, moraCourse:2,
      cognitiveSerial:Math.max(cognitiveRun?.serial ?? 0,cognitiveResume?.serial ?? 0,validSerial(value.cognitiveSerial)),
      cognitiveDaily:nonnegativeInt(value.cognitiveDaily),
      spatialExercises:value.spatialExercises ? readSpatialExercises(value.spatialExercises) : undefined,
      spatialScores:value.spatialScores ? readSpatialScores(value.spatialScores) : undefined,
      shareExercise:readShareExercise(value.shareExercise),
      shareProgress:readShareObservations(value.shareProgress),
      gridMapExercise:readGridMapExercise(value.gridMapExercise),
      gridMapProgress:readGridMapObservations(value.gridMapProgress),
      storyExercise:readStoryExercise(value.storyExercise),
      storyProgress:readStoryObservations(value.storyProgress),
      balanceExercise:readTier2Exercise('balance',value.balanceExercise),
      foldExercise:readTier2Exercise('fold',value.foldExercise),
      balanceProgress:readTier2Observations('balance',value.balanceProgress),
      foldProgress:readTier2Observations('fold',value.foldProgress),
      progressSettings:readProgressSettings(value.progressSettings),
      stagePick: value.stagePick?.day === dayKey() && isStage(value.stagePick.id)
        ? {day: value.stagePick.day, id: value.stagePick.id} : undefined,
      seenStages: Array.isArray(value.seenStages) ? [...new Set(value.seenStages.filter(isStage))] : [],
      playSettingsVersion: 2,
      bgmOn: value.bgmOn !== false, seOn: value.seOn !== false,
      bgm: volume(value.bgm, defaults.bgm), se: volume(value.se, defaults.se),
      limit: (value.playSettingsVersion === 1 || value.playSettingsVersion === 2) && (limit === 3 || limit === 5 || limit === 10) ? limit : 0,
      todayRuns: nonnegativeInt(value.todayRuns),
      distance: nonnegativeInt(value.distance), quick: value.quick ?? {},
      focus: focuses.includes(value.focus as Profile['focus']) ? value.focus! : defaults.focus,
      brainStats: Object.fromEntries(brainKinds.flatMap(kind => {
        const stat = value.brainStats?.[kind];
        if (!stat) return [];
        const seen = nonnegativeInt(stat.seen);
        return [[kind, { seen, first: Math.min(seen, nonnegativeInt(stat.first)) }]];
      })),
      collected, cardCount: collected.length,
      capsuleGauge: current ? nonnegativeInt(value.capsuleGauge) : nonnegativeInt(value.energy) % 8,
      eyeBreak: value.eyeBreak !== false,
      stampDays: nonnegativeInt(value.stampDays),
      setPity: Object.fromEntries(sets.map(series => [series.id, Math.min(5, nonnegativeInt(value.setPity?.[series.id]))])),
      duplicateStreak: Math.min(4, nonnegativeInt(value.duplicateStreak)),
      stars: Object.fromEntries(owned.map(key => [key, Math.max(1, Math.min(4, nonnegativeInt(value.stars?.[key]))) as PartStars])),
      known: Array.isArray(value.known) ? value.known.filter(char => kana.includes(char)) : defaults.known,
      numbers: value.numbers ?? {}, read: value.read ?? {}, trace: value.trace ?? {}, brain: value.brain ?? {},
      dotsProgress: cleanDots(value.dotsProgress), tangramProgress: cleanTangram(value.tangramProgress),
    });
    // Never discard the pilot's other learning or equipment because an
    // in-flight ticket is inconsistent or from a newer app. Preserve disk
    // verbatim and let the UI offer a reload rather than mint a legacy payout.
    if ((value.journeyV1!==undefined && !journeyV1) ||
        (value.sugoroku?.board?.v===3 && value.sugoroku.board.events!==undefined && !sanitized.sugoroku?.journeyRide) ||
        (value.sugorokuReward?.rideStar!==undefined && !sanitized.sugorokuReward?.rideStar) ||
        (value.sugoroku?.journeyRide!==undefined && !sanitized.sugoroku?.journeyRide) ||
        (value.sugorokuReward?.journeyRide!==undefined && !sanitized.sugorokuReward?.journeyRide) ||
        (value.autoGachaV100!==undefined && !sanitized.autoGachaV100) ||
        (value.sugorokuReward?.autoId!==undefined && !sanitized.sugorokuReward?.autoId) ||
        !consistentGacha(sanitized) || !consistentJourney(sanitized)) {
      sanitized.journeyReadOnly=true;
      // Legacy unticketed Boards and receipts stay readable for inspection;
      // neither settlement nor launch may run on a read-only document.
      if (sanitized.sugoroku?.journeyRide) sanitized.sugoroku=undefined;
      if (sanitized.sugorokuReward?.journeyRide) sanitized.sugorokuReward=undefined;
      sanitized.journeyV1=defaults.journeyV1;
    }
    const p=progression(sanitized), reveal=value.voucherRevealV91;
    const drop=reveal&&readCapsuleDrop(reveal.drop);
    return {...migrateIdleJourney(sanitized),progressionV91:p,
      ...(drop&&reveal&&reveal.serial===p.redeemed&&reveal.serial>0&&owned.includes(drop.key)
        ? {voucherRevealV91:{serial:reveal.serial,drop}}:{})};
  } catch {
    return initial();
  }
}
/** Counts one answered ひらめき question (first = solved without a wrong tap). */
export function recordBrain(save: Save, kind: BrainKind, first: boolean): Save {
  const stat = save.brainStats[kind] ?? { seen: 0, first: 0 };
  return { ...save, brainStats: { ...save.brainStats, [kind]: { seen: stat.seen + 1, first: stat.first + Number(first) } } };
}
export function persist(save: Save, storage: Pick<Storage, 'setItem'> = localStorage) {
  if (save.journeyReadOnly) return;
  try { storage.setItem(saveKey, JSON.stringify(save)); } catch { /* Play remains available in memory. */ }
}
export const owns = (save: Save, category: Category, index: number) =>
  save.owned.includes(partKey(category, index));
export function emblems(name: string) {
  return [...new Set(['★', ...Array.from({ length: 11 }, (_, index) => String(index)), ...name.slice(0, 1)])];
}
export function updateName(save: Save, raw: string): Save {
  const name = sanitizeName(raw);
  const emblem = emblems(name).includes(save.robot.emblem) ? save.robot.emblem : '★';
  return { ...save, name, robot: { ...save.robot, emblem } };
}

export function dailyLimitReached(save: Save, day = dayKey()) {
  const today = withToday(save, day);
  return today.limit !== 0 && today.stamps + today.tests + Math.floor((today.cognitiveDaily ?? 0)/4) >= today.limit;
}

export const partStars = (save: Save, category: Category, index: number) =>
  save.stars[partKey(category, index)] ?? 1;

export const equippedStars = (save: Save) =>
  Math.max(...categories.map(category => partStars(save, category, save.robot[category]??0)));

export function tomorrowKey(now = new Date()) {
  return dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
}

export const todaySeries = (save: Save, day = dayKey()) =>
  (day === save.day ? sets.find(series => series.id === save.featured) : undefined) ?? recommendedSet(save.owned, day);

export function collect(save: Save, ...ids: number[]): Save {
  const form = awakenedSet(save.robot);
  if (form) ids.push(28 + sets.indexOf(form));
  const collected = [...new Set([...save.collected, ...ids])];
  return { ...save, collected, cardCount: collected.length };
}

export function completeMission(previous: Save, energy: number, random = Math.random, day = dayKey(), trip?: Station,
  payout:'legacy'|'no-capsules'='legacy',analyticsOwner?:PilotId,analyticsSource:'mission'|'board'='mission') {
  const save = withToday(previous, day);
  const featured = todaySeries(save, day);
  const fullMovie = save.stamps === 0;
  const stampDays = save.stampDays + Number(fullMovie);
  const gauge = save.capsuleGauge + energy;
  const bonus = gauge >= 8;
  const firstBoss = trip?.boss && !save.collected.includes(trip.enemy);
  const kinds = [
    ...(firstBoss ? ['boss'] as const : []),
    'standard', ...(bonus ? ['standard'] as const : []),
    ...(fullMovie ? ['express'] as const : []),
    ...(fullMovie && stampDays % 7 === 0 ? ['legend'] as const : []),
  ] as const;
  const drops = [];
  let inventory = save;
  for (const kind of payout==='legacy'?kinds:[]) {
    const result = drawCapsule(inventory, random, kind, kind === 'boss' && trip ? sets[trip.line] : featured);
    inventory = { ...inventory, ...result.inventory };
    drops.push(result.drop);
  }
  const ids = trip?.enemy === 32 ? [32] : trip ? [trip.enemy, 1, 3, ...(trip.boss ? [12 + trip.line * 5] : []),
    ...(trip.line === 1 ? [5] : []), ...(trip.line === 3 ? [7] : [])] : [1, 3];
  const fresh = ids.find(id => !save.collected.includes(id));
  inventory = collect(inventory, ...ids);
  const completed:Save={ ...inventory, featured: featured.id, energy: save.energy + energy,
    capsuleGauge: payout==='legacy'?gauge - (bonus ? 8 : 0):save.capsuleGauge, distance: save.distance + Number(trip?.distance === save.distance),
    plays: save.plays + 1, stamps: save.stamps + 1, todayRuns: save.todayRuns + Number(!!trip), stampDays };
  return {
    save:recordParentAnalyticsCompletion(completed,analyticsOwner,day,analyticsSource),
    fullMovie, drops, ownedBefore: save.owned,
    card: fresh === undefined ? null : cards[fresh][1],
  };
}

const isSeed = (value:unknown):value is number =>
  typeof value==='number' && Number.isInteger(value) && value>=0 && value<=0xffffffff;
const validSerial = (value:unknown):number =>
  typeof value==='number' && Number.isSafeInteger(value) && value>=0 && value<Number.MAX_SAFE_INTEGER ? value : 0;
const drawSeed = (random:()=>number) => Math.floor(random()*0x100000000) >>> 0;
const practiceId = (kind:CognitiveKind,serial:number) => `${kind}:${serial.toString(36)}`;
function seededRng(seed:number) {
  let s=seed>>>0;
  return () => {
    s=(Math.imul(s,1664525)+1013904223)>>>0;
    return s/0x100000000;
  };
}

function readCognitiveRun(value:unknown):CognitiveRun|undefined {
  if(!value || typeof value!=='object') return;
  const run=value as Partial<CognitiveRun>;
  const {kind,level,seed,mode}=run, serial=validSerial(run.serial);
  if(run.v!==1 || !isCognitiveKind(kind) || !isSeed(seed) || !serial ||
    (level!==1 && level!==2 && level!==3 && level!==4) ||
    (mode!=='practice' && mode!=='redo' && mode!=='answered')) return;
  const avoid=Array.isArray(run.avoid) ? run.avoid.slice(-5).filter(q=>typeof q==='string' && q.length<=120) : [];
  return {v:1,kind,level,seed,serial,id:practiceId(kind,serial),mode,avoid,index:validSerial(run.index),
    ...(kind==='compose' && run.expandedCompose===true ? {expandedCompose:true as const} : {}),
    ...(run.forcedLevel===level ? {forcedLevel:level} : {}),
    ...(run.assisted===true ? {assisted:true} : {}),
    ...(kind==='mora' ? {
      moraVersion:2 as const,
      ...(run.unassessed===true ? {unassessed:true} : {}),
      ...(mode==='answered' && (run.moraVersion!==2 || run.moraRetired===true) ? {moraRetired:true as const} : {}),
      ...(run.moraVersion===2 && run.moraStep===1 && level===4 ? {moraStep:1 as const} : {}),
      ...(run.moraVersion===2 && run.moraWrong===true ? {moraWrong:true as const} : {}),
    } : {})};
}

/** Persona-free seeded question; reopening the same attempt keeps exact
 * choices, correct answer, order, and stable identity. */
export function questionForCognitive(run:CognitiveRun|undefined):CognitiveQuestion|undefined {
  if(!run) return;
  const {create}=cognitiveGames[run.kind];
  let q:CognitiveQuestion;
  // Lv1 composition has three facts. Prefer not repeating any of the last
  // five, but if exhausted, relax the oldest restriction first.
  for(let start=0;;start++) {
    const avoid=new Set(run.avoid.slice(start));
    const rng=seededRng(run.seed);
    q=run.kind==='compose' ? createCompose(run.level,rng,avoid,!run.expandedCompose) : create(run.level,rng,avoid);
    if(!avoid.has(q.id)) return q;
  }
}
function nextCognitive(save:Save,kind:CognitiveKind,random:()=>number,previous?:CognitiveRun):Save {
  const serial=Math.max(validSerial(save.cognitiveSerial),validSerial(save.cognitiveRun?.serial),validSerial(save.cognitiveResume?.serial))+1;
  const q=questionForCognitive(previous);
  const avoid=q && previous ? [...previous.avoid,q.id].slice(-5) : [];
  const forcedLevel=progressLevel(save.progressSettings,kind);
  const level=learningOffer(save.learningEngineV1,kind,progressFor(save.cognitiveProgress,kind).level,forcedLevel).level;
  const run:CognitiveRun={v:1,kind,level,seed:drawSeed(random),serial,index:previous ? previous.index+1 : 0,
    id:practiceId(kind,serial),mode:'practice',avoid,...(forcedLevel===undefined?{}:{forcedLevel}),
    ...(kind==='mora'?{moraVersion:2 as const}:{expandedCompose:true as const})};
  return {...save,cognitiveRun:run,cognitiveSerial:serial,...(kind==='mora'?{moraCourse:2 as const}:{})};
}
export function startCognitive(save:Save,kind:CognitiveKind,random=Math.random):Save {
  const today=withToday(save);
  if(dailyLimitReached(today)) return today;
  const forced=progressLevel(today.progressSettings,kind);
  if(today.cognitiveRun?.kind===kind) return today.cognitiveRun.forcedLevel===forced
    ? today : nextCognitive(today,kind,random,today.cognitiveRun);
  if(today.cognitiveResume?.kind===kind) {
    const restored={...today,cognitiveRun:today.cognitiveResume,cognitiveResume:today.cognitiveRun};
    return restored.cognitiveRun.forcedLevel===forced ? restored : nextCognitive(restored,kind,random,restored.cognitiveRun);
  }
  return {...nextCognitive(today,kind,random),cognitiveResume:today.cognitiveRun};
}
export function assistCognitive(save:Save,id:string):Save {
  const run=save.cognitiveRun;
  return run && run.id===id && run.mode==='practice' && !run.assisted
    ? {...save,cognitiveRun:{...run,assisted:true}} : save;
}
/** Once the visual answer support has been shown, reloading or unmuting
 * cannot turn this attempt back into a listening assessment. */
export function practiceCognitive(save:Save,id:string):Save {
  const run=save.cognitiveRun;
  return run?.kind==='mora' && run.id===id && run.mode==='practice' && !run.unassessed
    ? {...save,cognitiveRun:{...run,unassessed:true}} : save;
}
export function markMoraAttempt(save:Save,id:string,which:'step'|'wrong'):Save {
  const r=save.cognitiveRun;
  if(r?.kind!=='mora' || r.id!==id || r.mode==='answered') return save;
  if(which==='step') {
    if(r.level!==4 || r.moraStep===1) return save;
    return {...save,cognitiveRun:{...r,moraVersion:2,moraStep:1}};
  }
  if(r.moraWrong===true) return save;
  return {...save,cognitiveRun:{...r,moraVersion:2,moraWrong:true}};
}
export function redoCognitive(save:Save):Save {
  const run=save.cognitiveRun;
  if(run?.mode!=='answered' || run.moraRetired) return save;
  const serial=Math.max(validSerial(save.cognitiveSerial),validSerial(save.cognitiveResume?.serial),run.serial)+1;
  const id=practiceId(run.kind,serial);
  const foundation=save.foundationV1;
  const lesson=foundation?.lessons.practice;
  return {...save,...(foundation&&lesson?.id===run.id?{foundationV1:{...foundation,lessons:{...foundation.lessons,
    practice:{...lesson,id,firstChoice:undefined}}}}:{}),cognitiveSerial:serial,cognitiveRun:{...run,mode:'redo',serial,id,unassessed:undefined,moraStep:undefined,moraWrong:undefined}};
}
export function advanceCognitive(save:Save,random=Math.random):Save {
  const today=withToday(save), run=today.cognitiveRun;
  return run?.mode==='answered' && !dailyLimitReached(today) ? nextCognitive(today,run.kind,random,run) : today;
}
/** The answer, score, and answered cursor are written together. A correct-tap
 * callback for a stale attempt, a double tap, and redo cannot award a score. */
export function commitCognitiveAnswer(save:Save,id:string,a:CognitiveAnswer):Save {
  const run=save.cognitiveRun;
  if(!run || run.id!==id || run.mode==='answered') return save;
  if(run.mode==='redo') return {...save,cognitiveRun:{...run,mode:'answered'}};
  const s=withToday(save), q=questionForCognitive(run)!;
  const eligible=q.kind==='mora' ? !run.unassessed && s.sound && s.voice && a.eligible===true : a.eligible!==false;
  return chargeGiantQuestion({...s,...(run.kind==='mora'?{moraCourse:2 as const}:{}),cognitiveDaily:Math.min(Number.MAX_SAFE_INTEGER,(s.cognitiveDaily ?? 0)+1),
    cognitiveProgress:recordCognitive(s.cognitiveProgress,q,{...a,first:a.first && run.moraWrong!==true,eligible},run.assisted===true),
    cognitiveRun:{...run,mode:'answered'}});
}

/** An answer is latched before its animation. On reopening, a pending answer
 * gets the same result exactly once, without replaying or regrading it. */
export function startSpatialPractice(save:Save,kind:SpatialKind,random=Math.random):Save {
  let s=withToday(save);
  let existing=s.spatialExercises?.[kind];
  if(existing?.pending) s=finishSpatialPractice(s,kind,spatialAttemptId(kind,existing));
  if(dailyLimitReached(s)) return s;
  existing=s.spatialExercises?.[kind];
  const forced=progressLevel(s.progressSettings,kind);
  if(existing&&existing.forced===forced) return s;
  return {...s,spatialExercises:{...s.spatialExercises,[kind]:newSpatialExercise(kind,existing,
    learningOffer(s.learningEngineV1,kind,spatialAutoLevel(s.spatialScores,kind),forced).level,forced,random)}};
}
export function advanceSpatialPractice(save:Save,kind:SpatialKind,id:string,random=Math.random):Save {
  const s=withToday(save), prev=s.spatialExercises?.[kind];
  if(!prev?.answered||spatialAttemptId(kind,prev)!==id||dailyLimitReached(s)) return s;
  const forced=progressLevel(s.progressSettings,kind);
  return {...s,spatialExercises:{...s.spatialExercises,[kind]:newSpatialExercise(kind,prev,
    learningOffer(s.learningEngineV1,kind,spatialAutoLevel(s.spatialScores,kind),forced).level,forced,random)}};
}
export function saveSpatialPracticeInput(save:Save,kind:SpatialKind,id:string,input:SpatialInput):Save {
  const e=save.spatialExercises?.[kind];
  if(!e||spatialAttemptId(kind,e)!==id||e.answered||e.pending) return save;
  const trial=cleanSpatialInput(spatialQuestionFor(kind,e),input);
  return trial ? {...save,spatialExercises:{...save.spatialExercises,[kind]:{...e,progress:trial}}} : save;
}
export function latchSpatialPractice(save:Save,kind:SpatialKind,id:string,first:boolean):Save {
  const e=save.spatialExercises?.[kind];
  if(!e||spatialAttemptId(kind,e)!==id||e.answered||e.pending) return save;
  return {...save,spatialExercises:{...save.spatialExercises,[kind]:{...e,pending:{
    first:first&&!e.progress?.assisted&&!e.progress?.wrong
  }}}};
}
export function finishSpatialPractice(save:Save,kind:SpatialKind,id:string):Save {
  const e=save.spatialExercises?.[kind];
  if(!e?.pending||e.answered||spatialAttemptId(kind,e)!==id) return save;
  const today=withToday(save);
  return chargeGiantQuestion({...today,cognitiveDaily:Math.min(Number.MAX_SAFE_INTEGER,(today.cognitiveDaily??0)+1),
    spatialScores:recordSpatial(today.spatialScores,kind,e.level,e.pending.first),
    spatialExercises:{...today.spatialExercises,[kind]:{...e,pending:undefined,answered:true}}});
}
/** The activity is separate from all other exercise records and uses one
 * resumable, validated cursor per pilot. Evaluation latches before the reveal. */
export function startSharePractice(save:Save,random=Math.random):Save {
  let s=withToday(save);
  const old=s.shareExercise;
  if(old?.pending)s=finishSharePractice(s,shareAttemptId(old));
  if(dailyLimitReached(s))return s;
  const existing=s.shareExercise, forced=progressLevel(s.progressSettings,'share');
  if(existing&&existing.forced===forced)return s;
  return {...s,shareExercise:newShareExercise(existing,learningOffer(s.learningEngineV1,'share',shareAutoLevel(s.shareProgress),forced).level,forced,random)};
}
export function advanceSharePractice(save:Save,id:string,random=Math.random):Save {
  const s=withToday(save), old=s.shareExercise;
  if(!old?.answered||shareAttemptId(old)!==id||dailyLimitReached(s))return s;
  const forced=progressLevel(s.progressSettings,'share');
  return {...s,shareExercise:newShareExercise(old,learningOffer(s.learningEngineV1,'share',shareAutoLevel(s.shareProgress),forced).level,forced,random)};
}
export function saveSharePracticeInput(save:Save,id:string,input:ShareInput):Save {
  const e=save.shareExercise;
  if(!e||shareAttemptId(e)!==id||e.answered||e.pending)return save;
  const progress=cleanShareInput(shareQuestionFor(e),input,e.progress);
  return progress?{...save,shareExercise:{...e,progress}}:save;
}
export function latchSharePractice(save:Save,id:string,first:boolean):Save {
  const e=save.shareExercise;
  if(!e||shareAttemptId(e)!==id||e.answered||e.pending||!shareInputSolved(shareQuestionFor(e),e.progress))return save;
  return {...save,shareExercise:{...e,pending:{first:first&&!e.progress?.assisted&&!e.progress?.wrong}}};
}
export function finishSharePractice(save:Save,id:string):Save {
  const e=save.shareExercise;
  if(!e?.pending||e.answered||shareAttemptId(e)!==id||!shareInputSolved(shareQuestionFor(e),e.progress))return save;
  const s=withToday(save);
  return chargeGiantQuestion({...s,cognitiveDaily:Math.min(Number.MAX_SAFE_INTEGER,(s.cognitiveDaily??0)+1),
    shareProgress:recordShareObservation(s.shareProgress,e.level,e.pending.first),
    shareExercise:{...e,pending:undefined,answered:true}});
}
export function startGridMapPractice(save:Save,random=Math.random):Save {
  let s=withToday(save);
  const old=s.gridMapExercise;
  if(old?.pending)s=finishGridMapPractice(s,gridMapAttemptId(old));
  if(dailyLimitReached(s))return s;
  const existing=s.gridMapExercise, forced=progressLevel(s.progressSettings,'gridMap');
  if(existing&&existing.forced===forced)return s;
  return {...s,gridMapExercise:newGridMapExercise(existing,learningOffer(s.learningEngineV1,'gridMap',gridMapAutoLevel(s.gridMapProgress),forced).level,forced,random)};
}
export function advanceGridMapPractice(save:Save,id:string,random=Math.random):Save {
  const s=withToday(save), old=s.gridMapExercise;
  if(!old?.answered||gridMapAttemptId(old)!==id||dailyLimitReached(s))return s;
  const forced=progressLevel(s.progressSettings,'gridMap');
  return {...s,gridMapExercise:newGridMapExercise(old,learningOffer(s.learningEngineV1,'gridMap',gridMapAutoLevel(s.gridMapProgress),forced).level,forced,random)};
}
export function saveGridMapPracticeInput(save:Save,id:string,input:GridMapInput):Save {
  const e=save.gridMapExercise;
  if(!e||gridMapAttemptId(e)!==id||e.answered||e.pending)return save;
  const progress=cleanGridMapInput(gridMapQuestionFor(e),input,e.progress);
  return progress?{...save,gridMapExercise:{...e,progress}}:save;
}
export function latchGridMapPractice(save:Save,id:string,first:boolean):Save {
  const e=save.gridMapExercise;
  if(!e||gridMapAttemptId(e)!==id||e.answered||e.pending||!gridMapInputSolved(gridMapQuestionFor(e),e.progress))return save;
  return {...save,gridMapExercise:{...e,pending:{first:first&&!e.progress?.assisted&&!e.progress?.wrong}}};
}
export function finishGridMapPractice(save:Save,id:string):Save {
  const e=save.gridMapExercise;
  if(!e?.pending||e.answered||gridMapAttemptId(e)!==id||!gridMapInputSolved(gridMapQuestionFor(e),e.progress))return save;
  const s=withToday(save);
  return chargeGiantQuestion({...s,cognitiveDaily:Math.min(Number.MAX_SAFE_INTEGER,(s.cognitiveDaily??0)+1),
    gridMapProgress:recordGridMapObservation(s.gridMapProgress,e.level,e.pending.first),
    gridMapExercise:{...e,pending:undefined,answered:true}});
}
export function startStoryPractice(save:Save,random=Math.random):Save {
  let s=withToday(save);
  const old=s.storyExercise;
  if(old?.pending)s=finishStoryPractice(s,storyAttemptId(old));
  if(dailyLimitReached(s))return s;
  const existing=s.storyExercise, forced=progressLevel(s.progressSettings,'story');
  if(existing&&existing.forced===forced)return s;
  return {...s,storyExercise:newStoryExercise(existing,learningOffer(s.learningEngineV1,'story',storyAutoLevel(s.storyProgress),forced).level,forced,random)};
}
export function advanceStoryPractice(save:Save,id:string,random=Math.random):Save {
  const s=withToday(save), old=s.storyExercise;
  if(!old?.answered||storyAttemptId(old)!==id||dailyLimitReached(s))return s;
  const forced=progressLevel(s.progressSettings,'story');
  return {...s,storyExercise:newStoryExercise(old,learningOffer(s.learningEngineV1,'story',storyAutoLevel(s.storyProgress),forced).level,forced,random)};
}
export function saveStoryPracticeInput(save:Save,id:string,input:StoryInput):Save {
  const e=save.storyExercise;
  if(!e||storyAttemptId(e)!==id||e.answered||e.pending)return save;
  const progress=cleanStoryInput(storyQuestionFor(e),
    input.exposure==='heard'&&(!save.sound||!save.voice)?{...input,exposure:'visual'}:input,e.progress);
  return progress?{...save,storyExercise:{...e,progress}}:save;
}
export function latchStoryPractice(save:Save,id:string,first:boolean,eligible:boolean):Save {
  const e=save.storyExercise;
  if(!e||storyAttemptId(e)!==id||e.answered||e.pending||!storyInputSolved(storyQuestionFor(e),e.progress))return save;
  return {...save,storyExercise:{...e,pending:{evidence:storyEvidence(e.progress,first,eligible&&save.sound&&save.voice)}}};
}
export function finishStoryPractice(save:Save,id:string):Save {
  const e=save.storyExercise;
  if(!e?.pending||e.answered||storyAttemptId(e)!==id||!storyInputSolved(storyQuestionFor(e),e.progress))return save;
  const s=withToday(save);
  return chargeGiantQuestion({...s,cognitiveDaily:Math.min(Number.MAX_SAFE_INTEGER,(s.cognitiveDaily??0)+1),
    storyProgress:recordStoryObservation(s.storyProgress,e.level,e.pending.evidence),
    storyExercise:{...e,pending:undefined,answered:true}});
}
function copyLevels(input: unknown): Record<string, number> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  return Object.fromEntries(Object.entries(input)
    .filter(([key, value]) => /^(?:[ぁ-ゖ]|\d{1,2}|to10-[1-9]|(?:shape|pattern|compare|order|odd|memory|maze):[123]|(?:dots|tangram):[1234])$/.test(key)
      && typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2));
}
// Tier 2 exercises and evidence belong to the active pilot Save, not a shared deck.
export function startTier2Practice(save:Save,kind:Tier2Kind,random=Math.random):Save {
  const key=`${kind}Exercise` as const, old=save[key];
  let s=withToday(save);
  if(old?.pending)s=finishTier2Practice(s,kind,tier2AttemptId(kind,old));
  if(dailyLimitReached(s))return s;
  const e=s[key], forced=progressLevel(s.progressSettings,kind);
  if(e&&e.forced===forced)return s;
  return {...s,[key]:newTier2Exercise(kind,e,learningOffer(s.learningEngineV1,kind,tier2AutoLevel(s[`${kind}Progress`]),forced).level,forced,random)};
}
export function advanceTier2Practice(save:Save,kind:Tier2Kind,id:string,random=Math.random):Save {
  const s=withToday(save), key=`${kind}Exercise` as const,e=s[key];
  if(!e?.answered||tier2AttemptId(kind,e)!==id||dailyLimitReached(s))return s;
  const forced=progressLevel(s.progressSettings,kind);
  return {...s,[key]:newTier2Exercise(kind,e,learningOffer(s.learningEngineV1,kind,tier2AutoLevel(s[`${kind}Progress`]),forced).level,forced,random)};
}
export function saveTier2PracticeInput(s:Save,kind:Tier2Kind,id:string,input:Tier2Input):Save {
  const key=`${kind}Exercise` as const,e=s[key];
  if(!e||tier2AttemptId(kind,e)!==id||e.answered||e.pending)return s;
  const progress=cleanTier2Input(tier2QuestionFor(kind,e),input,e.progress);
  return progress?{...s,[key]:{...e,progress}}:s;
}
export function latchTier2Practice(s:Save,kind:Tier2Kind,id:string,first:boolean):Save {
  const key=`${kind}Exercise` as const,e=s[key];
  if(!e||tier2AttemptId(kind,e)!==id||e.answered||e.pending||!tier2Solved(tier2QuestionFor(kind,e),e.progress))return s;
  return {...s,[key]:{...e,pending:{first:first&&!e.progress?.assisted&&!e.progress?.wrong}}};
}
export function finishTier2Practice(save:Save,kind:Tier2Kind,id:string):Save {
  const key=`${kind}Exercise` as const,obs=`${kind}Progress` as const,e=save[key];
  if(!e?.pending||e.answered||tier2AttemptId(kind,e)!==id)return save;
  const q=tier2QuestionFor(kind,e), s=withToday(save);
  if(!tier2Solved(q,e.progress)||dailyLimitReached(s))return s;
  return chargeGiantQuestion({...s,cognitiveDaily:Math.min(Number.MAX_SAFE_INTEGER,(s.cognitiveDaily??0)+1),
    [obs]:recordTier2Observation(s[obs],q,e.pending.first),[key]:{...e,pending:undefined,answered:true}});
}

function boardProfile(value: unknown,settings?:ProgressSettings): DeckProfile {
  const data = value && typeof value === 'object' ? value as Partial<DeckProfile> : {};
  return {
    known: Array.isArray(data.known) ? [...new Set(data.known.filter(ch => kana.includes(ch)))].slice(0, kana.length) : [...starterKana],
    numbers: copyLevels(data.numbers), read: copyLevels(data.read), trace: copyLevels(data.trace), brain: copyLevels(data.brain),
    dotsProgress: cleanDots(data.dotsProgress), tangramProgress: cleanTangram(data.tangramProgress),
    ...(settings ? {progressSettings:settings} : {}),
  };
}
function boardTheme(n: unknown): number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 4 ? n : 0;
}
export function readSugorokuRun(value: unknown): SugorokuRun | undefined {
  if (!value || typeof value !== 'object') return;
  const s = value as Partial<SugorokuRun>;
  const board = readBoard(s.board);
  if (!board || s.v!==(board.v===3 ? 2 : 1) || !isSeed(s.seed)) return;
  const active=currentBoardChallenge(board);
  const a = s.pending;
  const pending:BoardAnswer|undefined = board.phase === 'question' && a && a.index === board.solved &&
    (board.v!==3 || (active && a.slotId===active.slotId)) && typeof a.first === 'boolean' &&
    (a.charge === 1 || a.charge === 2 || a.charge === 4) ? {
      index:a.index, first:a.first, charge:a.charge, slips:nonnegativeInt(a.slips),
      ...(active ? {slotId:active.slotId} : {}),
      ...(typeof a.qualified==='boolean' ? {qualified:a.qualified} : {}),
      ...(typeof a.eligible==='boolean' ? {eligible:a.eligible} : {}),
      ...(a.kotoba===true && a.eligible===false ? {kotoba:true as const} : {}),
    } : undefined;
  const cognitiveDeck=board.v!==1 ? readCognitiveDeck(s.cognitiveDeck) : undefined;
  if(board.v===3 && !cognitiveDeck) return;
  const spatialVersion=board.v===3&&(s.spatialVersion===1||s.spatialVersion===2||s.spatialVersion===3||s.spatialVersion===4||s.spatialVersion===5||s.spatialVersion===6||s.spatialVersion===7||s.spatialVersion===8||s.spatialVersion===9)?s.spatialVersion:undefined;
  const modernSpatial=spatialVersion!==undefined;
  const origin = diceOrigin(s.diceOrigin, board);
  const spatialAuto=Object.fromEntries((spatialVersion!==undefined&&spatialVersion>=6?[...spatialKinds,'share','gridMap','story','balance','fold'] as const:spatialVersion===5?[...spatialKinds,'share','gridMap','story'] as const:spatialVersion===4?[...spatialKinds,'share','gridMap'] as const:spatialVersion===3?[...spatialKinds,'share'] as const:spatialKinds.slice(0,spatialVersion===2?4:2)).flatMap(k=>{
    const l=s.spatialAuto?.[k];
    return l===1||l===2||l===3||l===4?[[k,l]]:[];
  }));
  const deferred=s.nextProgressSettings===null?null:boardQuestionSettings(readProgressSettings(s.nextProgressSettings),spatialVersion);
  const ride=readRide(s.journeyRide);
  const carried=spatialVersion===8&&board.v===3&&Array.isArray(s.carried)&&s.carried.length<=board.solved&&s.carried.every(isBoardKind)?s.carried:undefined;
  const scheduled=s.scheduledKinds;
  const scheduledKinds=spatialVersion===9 && scheduled && BOARD_SLOT_IDS.every(id=>isBoardKind(scheduled[id])) &&
    new Set(BOARD_SLOT_IDS.map(id=>scheduled[id])).size===BOARD_SLOT_IDS.length
    ? Object.fromEntries(BOARD_SLOT_IDS.map(id=>[id,scheduled[id]])) as SugorokuRun['scheduledKinds'] : undefined;
  // The ride serial picks the rotating deck, so it is needed before any question is rebuilt.
  const run:SugorokuRun={...(ride?{journeyRide:ride}:{}),...(s.learningVersion===1&&board.v===3?{learningVersion:1 as const,study:board.phase==='question'?readBoardStudy(s.study,board.solved):undefined}:{}),v:s.v, theme:boardTheme(s.theme), seed:s.seed, atDistance:nonnegativeInt(s.atDistance),
    atPlay:nonnegativeInt(s.atPlay), profile:boardProfile(s.profile,modernSpatial?boardQuestionSettings(readProgressSettings(s.profile?.progressSettings),spatialVersion):undefined), board, earned:Math.min(board.v===1?40:4*board.solved, nonnegativeInt(s.earned)), pending,
    ...(cognitiveDeck ? {cognitiveDeck} : {}),
    ...(carried?.length ? {carried} : {}),
    ...(scheduledKinds ? {scheduledKinds} : {}),
    ...(spatialVersion===9&&s.smallStepV133===true?{smallStepV133:true as const}:{}),
    ...(modernSpatial ? {spatialVersion,spatialAuto,...(deferred!==undefined?{nextProgressSettings:deferred}:{})}:{}),
    ...(board.v===3 || s.moraVersion===2 ? {moraVersion:2} : {}),
    ...(cognitiveDeck && board.phase==='question' && s.cognitiveAssisted===true ? {cognitiveAssisted:true} : {}),
    ...(cognitiveDeck && board.phase==='question' && s.cognitiveUnassessed===true ? {cognitiveUnassessed:true} : {}),
    ...(origin === undefined ? {} : { diceOrigin:origin }),
    ...(active?.slotId==='final-scan' && isBoardAngle(s.turntableAngle) ? {turntableAngle:s.turntableAngle} : {}) };
  if(pending && board.v===2 && (s.moraVersion!==2 || a?.legacyMora===true) &&
    currentSugorokuQuestion(run)?.kind==='mora') pending.legacyMora=true;
  if(active && s.mazeProgress) {
    const q=currentSugorokuQuestion(run);
    if(q?.kind==='maze') {
      const progress=readMazeProgress(q,s.mazeProgress);
      if(progress) run.mazeProgress=progress;
    }
  }
  if(modernSpatial&&s.spatialInput) {
    const q=currentSugorokuQuestion(run);
    if(isSpatial(q)) {
      const progress=cleanSpatialInput(q,s.spatialInput);
      if(progress) run.spatialInput=progress;
    }
  }
  if(spatialVersion&&spatialVersion>=3&&board.phase==='question') {
    const q=currentSugorokuQuestion(run);
    if(q?.kind==='share') {
      run.shareInput=cleanShareInput(q,s.shareInput);
      if(run.pending&&!shareInputSolved(q,run.shareInput))run.pending=undefined;
    } else if(q?.kind==='gridMap'&&spatialVersion>=4) {
      run.gridMapInput=cleanGridMapInput(q,s.gridMapInput);
      if(run.pending&&!gridMapInputSolved(q,run.gridMapInput))run.pending=undefined;
    } else if(q?.kind==='story'&&spatialVersion>=5) {
      run.storyInput=cleanStoryInput(q,s.storyInput);
      if(run.pending&&!run.pending.kotoba&&!storyInputSolved(q,run.storyInput))run.pending=undefined;
    } else if(spatialVersion>=6&&isTier2(q)){
      run.tier2Input=cleanTier2Input(q,s.tier2Input);
      if(run.pending&&!tier2Solved(q,run.tier2Input))run.pending=undefined;
    }
  }
  const quality=readPatrolQuality(s.patrolQuality,run,slot=>modernDeck(run)[slot].kind);
  if(quality) {
    run.patrolQuality=quality;
    if(run.pending && a?.proof) {
      const q=currentSugorokuQuestion(run);
      const proof=q && pendingPatrolProof(a.proof,run,q);
      if(proof)run.pending.proof=proof;
    }
  }
  if (s.journeyRide!==undefined) {
    if (!ride || board.v!==3 || run.learningVersion!==1 || !run.patrolQuality) return;
    if (board.events?.v!==ride.eventVersion) return;
    if (ride.eventVersion && s.pending!==undefined && !run.pending) return;
    run.theme=worlds[ride.worldId].theme;
  }
  if (board.v===3 && board.events && !run.journeyRide) return;
  return run;
}
function readCapsuleDrop(raw:Partial<CapsuleDrop>|undefined):CapsuleDrop|undefined {
  const p = raw && partCatalog.find(q => q.key === raw.key);
  if (!p || !raw) return;
  const bonusColor = raw.bonusColor && partCatalog.find(q => q.key === raw.bonusColor?.key && q.category === 'color');
  const kind = (['standard','boss','express','legend'] as const).find(x => raw.kind === x) ?? 'standard';
  const rarity = kind === 'legend' ? 'rainbow' : kind === 'express' && (raw.rarity === 'gold' || raw.rarity === 'rainbow') ? raw.rarity : p.rarity;
  return {...p,kind,rarity,bonusColor,stars:Math.max(1,Math.min(4,nonnegativeInt(raw.stars))) as PartStars,
    isNew:raw.isNew===true,upgraded:raw.upgraded===true};
}
function readSugorokuReward(value: unknown): SugorokuReward | undefined {
  if (!value || typeof value !== 'object') return;
  const r = value as Partial<SugorokuReward>;
  if (r.v !== 1 || !Array.isArray(r.drops) || !r.phase) return;
  const modern = r.qualityTier===0||r.qualityTier===1||r.qualityTier===2;
  const phases:SugorokuReward['phase'][]=modern?['theater','pilot','patrol-rewards','capsule']:['theater','pilot','capsule'];
  if (!phases.includes(r.phase)) return;
  const automatic=modern && r.phase==='capsule';
  if (automatic && (typeof r.autoId!=='string' || !r.autoId || r.drops.length!==1 || r.capsuleIndex!==0)) return;
  const drops = modern&&!automatic?[]:r.drops.slice(0,5).flatMap(raw=>readCapsuleDrop(raw)??[]);
  if (!drops.length&&(!modern||automatic)) return;
  // A depleted native tier may promote a remaining part, never downgrade it.
  if (automatic) {
    const d=drops[0];
    if (d.kind!=='standard' || d.bonusColor) return;
    d.rarity=r.qualityTier===2?'rainbow':r.qualityTier===1&&d.rarity==='silver'?'gold':d.rarity;
  }
  const charge=r.boost?.charge;
  const boost = modern&&r.phase==='pilot'&&(charge===0||charge===1||charge===2)
    ? {charge,weakBonus:r.boost?.weakBonus===true} : undefined;
  const ride=readRide(r.journeyRide);
  if (r.journeyRide!==undefined && (!ride || !modern)) return;
  if (r.rideStar!==undefined && (ride?.eventVersion!==1 || r.rideStar!==true ||
      (r.phase!=='theater' && r.phase!=='pilot'))) return;
  return { v:1, theme:ride?worlds[ride.worldId].theme:boardTheme(r.theme), atDistance:nonnegativeInt(r.atDistance), tripDistance:nonnegativeInt(r.tripDistance),
    ...(ride ? {journeyRide:ride} : {}), ...(r.rideStar?{rideStar:true}:{}), ...(automatic?{autoId:r.autoId}:{}),
    phase:r.phase, capsuleIndex:modern?0:Math.min(drops.length-1,nonnegativeInt(r.capsuleIndex)), fullMovie:r.fullMovie === true, drops,
    ownedBefore:Array.isArray(r.ownedBefore) ? r.ownedBefore.filter(key => validParts.has(key)) : [],
    card:typeof r.card === 'string' && cards.some(c => c[1] === r.card) ? r.card : null,
    ...(modern?{qualityTier:r.qualityTier,
      ...(r.receipt==='used'||(r.phase==='patrol-rewards'&&r.receipt==='seen')?{receipt:r.receipt}:{}),
      ...(r.stampBonus===true?{stampBonus:true}:{}),...(boost?{boost}:{}),
      ...(r.wantedBossId===0||r.wantedBossId===1||r.wantedBossId===2||r.wantedBossId===3?{wantedBossId:r.wantedBossId}:{})}:{}) };
}
export function makeSugorokuRun(save: Save, random = Math.random, voiceEligible=save.sound&&save.voice, version:2|3=3,spatialEnabled:boolean|BoardSpatialVersion=8): SugorokuRun {
  // The engine's recommendation outranks the older, never-decreasing scores.
  const auto=(kind:Question['kind'],fallback:Lv4)=>learningOffer(save.learningEngineV1,kind,fallback).level;
  const level=(kind:CognitiveKind):1|2 => auto(kind,progressFor(save.cognitiveProgress,kind).level)===1 ? 1 : 2;
  return { v:version===3?2:1, theme:1, seed:drawSeed(random),
    atPlay:save.plays, atDistance:version===3&&spatialEnabled?routeLimit(save.distance,save.progressSettings):save.distance,
    profile:boardProfile(save,version===3&&spatialEnabled?boardQuestionSettings(save.progressSettings,spatialEnabled===true?1:spatialEnabled):undefined),
    board:newBoard(version), earned:0, moraVersion:2,
    ...(version===3 && typeof spatialEnabled==='number' && spatialEnabled>=6 ? {patrolQuality:newPatrolQuality()} : {}),
    ...(version===3&&spatialEnabled?{spatialVersion:spatialEnabled===true?1:spatialEnabled,
      spatialAuto:{
        ...Object.fromEntries(spatialKinds.slice(0,spatialEnabled===1||spatialEnabled===true?2:4)
          .map(kind=>[kind,auto(kind,spatialAutoLevel(save.spatialScores,kind))])),
        ...(typeof spatialEnabled==='number'&&spatialEnabled>=3?{share:auto('share',shareAutoLevel(save.shareProgress))}:{}),
        ...(typeof spatialEnabled==='number'&&spatialEnabled>=4?{gridMap:auto('gridMap',gridMapAutoLevel(save.gridMapProgress))}:{}),
        ...(typeof spatialEnabled==='number'&&spatialEnabled>=5?{story:auto('story',storyAutoLevel(save.storyProgress))}:{}),
        ...(typeof spatialEnabled==='number'&&spatialEnabled>=6?{balance:auto('balance',tier2AutoLevel(save.balanceProgress)),fold:auto('fold',tier2AutoLevel(save.foldProgress))}:{}),
      },
    }:{}),
    cognitiveDeck:{v:1,compose:level('compose'),mora:level('mora'),voice:voiceEligible===true} };
}
// Leave makeSugorokuRun and its legacy fixture semantics unchanged. Only a
// genuinely new departure gets a ticket; resuming a v9.3 board never does.
export function startJourney(save:Save, owner:PilotId, random=Math.random, requested?:WorldId, tour:JourneyTour='day'):Save {
  if (dailyLimitReached(save)) return save;
  const start=depart(save,owner,requested,tour);
  if (!start) return save;
  const { journeyV1, journeyRide }=start;
  const run:SugorokuRun={...makeSugorokuRun(save,random,save.sound&&save.voice,3,9),board:newEventBoard(),learningVersion:1,
    theme:worlds[journeyRide.worldId].theme,journeyRide,smallStepV133:true};
  run.scheduledKinds=adaptiveBoardKinds(boardTurn(run),run.cognitiveDeck?.voice===true,save.learningEngineV1,true);
  return {...save,journeyV1,sugoroku:run};
}
type GeneratedDeck = ReturnType<typeof createBoardV3Deck>;
const boardDeckCache = new WeakMap<DeckProfile,{key:string;deck:GeneratedDeck}>();
/** The ride number picks the rotating deck. The twins start half a ring apart,
 * so they are not asked the same themes when they play side by side. */
export function boardTurn(run:Pick<SugorokuRun,'spatialVersion'|'journeyRide'|'atPlay'>):number {
  if((run.spatialVersion??0)<7)return run.atPlay;
  return (run.journeyRide?.serial??run.atPlay)+((run.spatialVersion??0)>=8&&run.journeyRide?.owner==='riku'?7:0);
}
/** Move an unfinished older ride to the shuffled deck where it stands. The
 * route, stamps, rewards and proofs stay; every question not yet answered
 * (including a half-done one) is replaced by a theme this ride has not had. */
export function upgradeSugorokuDeck(save:Save):Save {
  const run=save.sugoroku;
  if(!run||run.board.v!==3||run.learningVersion!==1||(run.spatialVersion??0)>=8||run.pending||run.board.phase==='complete')return save;
  const deck=modernDeck(run), id=boardFoundationId(run), foundation=save.foundationV1;
  const {spatialAuto,cognitiveDeck,profile}=makeSugorokuRun(save,()=>0);
  const {board:_board,...lessons}=foundation?.lessons??{};
  return {...save,
    ...(foundation?.lessons.board?.id===id?{foundationV1:{...foundation,lessons}}:{}),
    ...(save.learningEngineV1?{learningEngineV1:dropAttempt(save.learningEngineV1,boardStudySession(run)+':'+run.board.solved)}:{}),
    sugoroku:{...run,spatialVersion:8,spatialAuto,cognitiveDeck,profile,carried:run.board.completedSlots.map(slot=>deck[slot].kind),
      nextProgressSettings:undefined,study:undefined,cognitiveAssisted:undefined,cognitiveUnassessed:undefined,mazeProgress:undefined,
      turntableAngle:undefined,spatialInput:undefined,shareInput:undefined,gridMapInput:undefined,storyInput:undefined,tier2Input:undefined}};
}
function modernDeck(run:SugorokuRun,legacyRescue=true):GeneratedDeck {
  const d=run.cognitiveDeck, line=station(run.atDistance).line;
  const turn=boardTurn(run);
  const done=run.board.v===3 && run.carried ? Object.fromEntries(run.board.completedSlots.slice(0,run.carried.length)
    .map((slot,i)=>[slot,run.carried![i]])) as BoardKinds : undefined;
  const key=[legacyRescue,run.seed,turn,line,d?.compose,d?.mora,d?.voice,run.spatialVersion,run.smallStepV133,run.spatialAuto?.bridge,run.spatialAuto?.camera,run.spatialAuto?.turntable,run.spatialAuto?.cargo,run.spatialAuto?.share,run.spatialAuto?.gridMap,run.spatialAuto?.story,run.spatialAuto?.balance,run.spatialAuto?.fold,run.carried,
    run.scheduledKinds && BOARD_SLOT_IDS.map(id=>run.scheduledKinds![id])].join(':');
  const prior=boardDeckCache.get(run.profile);
  if(prior?.key===key) return prior.deck;
  const deck=createBoardV3Deck({ ...run.profile, name:'', focus:'patrol',smallStepV133:run.smallStepV133 },turn,seededRng(run.seed),line,d,run.spatialVersion,run.spatialAuto,legacyRescue,done,
    run.spatialVersion===9 ? run.scheduledKinds : undefined);
  boardDeckCache.set(run.profile,{key,deck});
  return deck;
}
export function questionsForSugoroku(run: SugorokuRun) {
  if(run.board.v===3) {
    const deck=modernDeck(run);
    return BOARD_SLOT_IDS.map(slot=>deck[slot]);
  }
  return createSugorokuDeck({ ...run.profile, name:'', focus:'patrol' }, run.atPlay, seededRng(run.seed),
    station(run.atDistance).line,run.board.v,run.cognitiveDeck);
}
/** The rendered prompt and the commit use the same stable slot, independent of skipped detours. */
export function currentSugorokuQuestion(run:SugorokuRun, baseline=false, legacyRescue=true) {
  if(run.board.phase!=='question') return;
  if(run.board.v===3) {
    const slot=currentBoardChallenge(run.board)?.slotId;
    if(!slot)return;
    const q=modernDeck(run,legacyRescue)[slot];
    return baseline? q:boardStudyQuestion(q,run.study,studySeed(run.seed+':'+slot),
      {...run.profile,name:'',focus:'patrol',legacyCompose:run.spatialVersion!==9,smallStepV133:run.smallStepV133});
  }
  return questionsForSugoroku(run)[run.board.solved];
}
export function offeredBoardQuestion(save:Save,run:SugorokuRun,baseline=false) {
  const owner=save.journeyV1?.owner;
  return currentSugorokuQuestion(run,baseline,foundationMode(save.foundationV1,owner,'numbers')==='off');
}
export function prepareCognitiveFoundation(save:Save):Save {
  const run=save.cognitiveRun;
  if(run?.kind!=='compose'||run.mode==='answered')return save;
  const q=questionForCognitive(run)!;
  return freezeFoundation(save,'practice',run.id,q,'compose',{initialLevel:run.level,level:run.level,fixed:run.forcedLevel!==undefined});
}
export function prepareBoardStudy(save:Save):Save {
  const run=save.sugoroku;
  if(!run||run.pending||run.board.phase!=='question')return save;
  const base=offeredBoardQuestion(save,run,true);
  if(!base)return save;
  const offer=studyOffer(save,base,run.profile.progressSettings);
  // The older deck mixed five Lv4 facts with Lv2/Lv3 pictures.
  if(run.spatialVersion===8&&base.kind==='compose'&&!offer.fixed&&offer.level===4)
    offer.level=([4,3,4,2] as const)[composeVisit(boardTurn(run))%4];
  const state=freezeFoundation(save,'board',boardFoundationId(run),base,currentBoardChallenge(run.board)?.slotId??'station',offer,boardStudySession(run));
  if(!run.learningVersion || run.study)return state;
  const study:BoardStudy={ordinal:run.board.solved,revision:0,
    level:offer.level,initialLevel:offer.initialLevel,guide:offer.guide,fixed:offer.fixed};
  const slot=currentBoardChallenge(run.board)?.slotId;
  if((run.spatialVersion??0)>=8&&slot) {
    // Themes come back after two or three rides: bring a different question.
    const seed=studySeed(run.seed+':'+slot), profile={...run.profile,name:'',focus:'patrol',legacyCompose:run.spatialVersion!==9,smallStepV133:run.smallStepV133} as const;
    const opening=freshestOpening(boardStudyQuestion(base,study,seed,profile),seed,recentFacts(save.learningEngineV1,base.kind),profile);
    if(opening)study.opening=opening;
  }
  return {...state,sugoroku:{...run,study}};
}
export function storeSugorokuMaze(run:SugorokuRun,progress:MazeProgress):SugorokuRun {
  if(run.board.v!==3 || run.pending) return run;
  const q=currentSugorokuQuestion(run);
  if(q?.kind!=='maze') return run;
  const valid=readMazeProgress(q,progress);
  if(!valid || valid.state.won) return run;
  return {...run,mazeProgress:valid};
}
function useBoardDifficulty(run:SugorokuRun,value:ProgressSettings|undefined):SugorokuRun {
  const {progressSettings:_old,...source}=run.profile;
  return {...run,profile:{...source,...(value?{progressSettings:value}:{})},nextProgressSettings:undefined};
}
function boardSupportsTheme(version:SugorokuRun['spatialVersion'],kind:(typeof PROGRESS_THEMES)[number]) {
  const marker=version??0;
  if(kind==='balance'||kind==='fold')return marker>=6;
  if(kind==='story')return marker>=5;
  if(kind==='gridMap')return marker>=4;
  if(kind==='share')return marker>=3;
  if(kind==='turntable'||kind==='cargo')return marker>=2;
  return true;
}
function boardQuestionSettings(s:ProgressSettings|undefined,version:SugorokuRun['spatialVersion']) {
  if(!s||(version!==undefined&&version>=6))return questionSettings(s);
  const perTheme={...s.perTheme};
  for(const kind of PROGRESS_THEMES) if(!boardSupportsTheme(version,kind)) delete perTheme[kind];
  const filtered={...s,perTheme};
  return PROGRESS_THEMES.some(k=>boardSupportsTheme(version,k)&&progressLevel(filtered,k)!==undefined)
    ? questionSettings(filtered) : undefined;
}
export function syncSugorokuProgress(save:Save):Save {
  const r=save.sugoroku;
  if(!r?.spatialVersion||r.board.phase==='complete') return save;
  const next=boardQuestionSettings(save.progressSettings,r.spatialVersion);
  const same=PROGRESS_THEMES.filter(k=>boardSupportsTheme(r.spatialVersion,k)).every(k=>progressLevel(r.profile.progressSettings,k)===progressLevel(next,k));
  if(same) return r.nextProgressSettings===undefined ? save : {...save,sugoroku:{...r,nextProgressSettings:undefined}};
  const preserving=r.board.phase==='question';
  return {...save,sugoroku:preserving ? {...r,nextProgressSettings:next??null} : useBoardDifficulty(r,next)};
}
export function storeSugorokuSpatial(run:SugorokuRun,progress:SpatialInput):SugorokuRun {
  if(!run.spatialVersion||run.pending) return run;
  const q=currentSugorokuQuestion(run);
  if(!isSpatial(q)) return run;
  const valid=cleanSpatialInput(q,progress);
  return valid?{...run,spatialInput:valid}:run;
}
export function storeSugorokuShare(run:SugorokuRun,progress:ShareInput):SugorokuRun {
  if(!run.spatialVersion||run.spatialVersion<3||run.pending)return run;
  const q=currentSugorokuQuestion(run);
  if(q?.kind!=='share')return run;
  const valid=cleanShareInput(q,progress,run.shareInput);
  return valid?{...run,shareInput:valid}:run;
}
export function storeSugorokuGridMap(run:SugorokuRun,progress:GridMapInput):SugorokuRun {
  if(!run.spatialVersion||run.spatialVersion<4||run.pending)return run;
  const q=currentSugorokuQuestion(run);
  if(q?.kind!=='gridMap')return run;
  const valid=cleanGridMapInput(q,progress,run.gridMapInput);
  return valid?{...run,gridMapInput:valid}:run;
}
export function storeSugorokuStory(run:SugorokuRun,progress:StoryInput):SugorokuRun {
  if(!run.spatialVersion||run.spatialVersion<5||run.pending)return run;
  const q=currentSugorokuQuestion(run);
  if(q?.kind!=='story')return run;
  const valid=cleanStoryInput(q,progress,run.storyInput);
  return valid?{...run,storyInput:valid}:run;
}
export function storeSugorokuTier2(run:SugorokuRun,progress:Tier2Input):SugorokuRun {
  if(!run.spatialVersion||run.spatialVersion<6||run.pending)return run;
  const q=currentSugorokuQuestion(run);
  if(!isTier2(q))return run;
  const valid=cleanTier2Input(q,progress,run.tier2Input);
  return valid?{...run,tier2Input:valid}:run;
}
/** Advances the question and learning statistics in a single saved transition. */
export function commitSugorokuAnswer(save: Save): Save {
  const run = save.sugoroku;
  if (!run || !run.pending) return save;
  const a = run.pending;
  const question = offeredBoardQuestion(save,run);
  const owner=save.journeyV1?.owner ?? save.foundationV1?.owner;
  const kotobaRound=a.kotoba===true && a.eligible===false &&
    (question?.kind==='word' || owner==='ao' && (question?.kind==='story'||question?.kind==='trace'));
  if(!question||(question.kind==='share'&&!shareInputSolved(question,run.shareInput))||
    (question.kind==='gridMap'&&!gridMapInputSolved(question,run.gridMapInput))||
    (question.kind==='story'&&!kotobaRound&&!storyInputSolved(question,run.storyInput))||
    (isTier2(question)&&!tier2Solved(question,run.tier2Input)))
    return {...save,sugoroku:{...run,pending:undefined}};
  const board = boardReducer(run.board, { type:'solve', index:a.index, slotId:a.slotId });
  if (board === run.board) return { ...save, sugoroku:{ ...run, pending:undefined } };
  let next = { ...withToday(save) };
  const kanaRound=save.foundationV1?.lastKana?.lesson.id===boardFoundationId(run);
  const foundationRound=a.eligible===false&&(kotobaRound||foundationNumber(question)||kanaRound||
    question.kind==='read'&&foundationMode(save.foundationV1,save.journeyV1?.owner,'kana')!=='off');
  if(foundationRound) {
    // The existing eligibility bit survives on v2. A foundation result has no
    // legacy skill evidence, including when a second device settles the board.
  } else if(question.kind==='share') {
    next.shareProgress=recordShareObservation(next.shareProgress,question.level,
      a.first&&!a.slips&&!run.shareInput?.assisted&&!run.shareInput?.wrong);
  } else if(question.kind==='gridMap') {
    next.gridMapProgress=recordGridMapObservation(next.gridMapProgress,question.level,
      a.first&&!a.slips&&!run.gridMapInput?.assisted&&!run.gridMapInput?.wrong);
  } else if(question.kind==='story') {
    next.storyProgress=recordStoryObservation(next.storyProgress,question.level,
      storyEvidence(run.storyInput,a.first&&!a.slips,a.eligible===true));
  } else if(isTier2(question)) {
    const obs=`${question.kind}Progress` as const;
    next[obs]=recordTier2Observation(next[obs],question,a.first&&!a.slips&&!run.tier2Input?.assisted&&!run.tier2Input?.wrong);
  } else if(isSpatial(question)) {
    next.spatialScores=recordSpatial(next.spatialScores,question.kind,question.level,a.first&&!run.spatialInput?.assisted&&!run.spatialInput?.wrong);
  } else if (isCognitive(question)) {
    // Eligibility is captured at answer time, before a reload could mute
    // the app. The voice snapshot only determines deck membership.
    const outcome=question.kind==='mora' && run.cognitiveUnassessed===true ? {...a,eligible:false} : a;
    if(!a.legacyMora) {
      if(question.kind==='mora') next.moraCourse=2;
      next.cognitiveProgress=recordCognitive(next.cognitiveProgress,question,outcome,run.cognitiveAssisted===true || (a.slips ?? 0)>0);
    }
  } else if (isBrain(question)) {
    const key = brainKey(question);
    if (question.kind === 'dots') next.dotsProgress = recordDots(next.dotsProgress, question.figure, question.assist, a.slips ?? 0);
    if (question.kind === 'tangram') next.tangramProgress = recordTangram(next.tangramProgress, question.puzzle, question.guide, a.slips ?? 0);
    const mastery = next.brain[key] ?? 0;
    next = recordBrain({ ...next, brain:{ ...next.brain, [key]:Math.min(2, mastery + Number(a.first || !mastery)) } }, question.kind, a.first);
  } else if (question.kind !== 'word') {
    const field = question.kind === 'trace' ? 'trace' : typeof question.value === 'number' ? 'numbers' : 'read';
    const key = question.kind === 'complement' ? 'to10-' + question.value : String(question.value);
    const map = next[field], mastery = map[key] ?? 0;
    const owner=save.journeyV1?.owner;
    const domain=field==='read'||field==='trace'&&typeof question.value==='string'&&!/^\d+$/.test(question.value)?'kana':'numbers';
    const legacy=owner==='riku'&&foundationMode(save.foundationV1,owner,domain)==='off';
    if(a.first||legacy) next = { ...next, [field]:{ ...map, [key]:Math.min(2, mastery + 1) } };
    if (!run.learningVersion && (question.kind === 'count' || question.kind === 'pods') && question.value > 0) {
      const q = next.quick[key] ?? { seen:0, fast:0 };
      next = { ...next, quick:{ ...next.quick, [key]:{ seen:q.seen+1, fast:q.fast+Number(a.charge===4) } } };
    }
  }
  if((kotobaRound && question.kind==='story') || question.kind==='word' &&
      (owner==='ao' && foundationMode(save.foundationV1,owner,'kana')!=='off' ||
       owner==='riku' && (kotobaRound || save.learningEngineV1?.skills.word?.recommended===4))) {
    const progress=next.kotobaV1??{v:1 as const,domains:{}};
    const key=question.kind==='story'?'boardStory':'boardWord';
    next.kotobaV1={...progress,[key]:(progress[key]??0)+1};
  }
  const charge=!kotobaRound&&(question.kind==='share'||question.kind==='gridMap'||question.kind==='story'||isTier2(question))?2:a.charge;
  const finalized:SugorokuRun={ ...run, board,
    ...(run.patrolQuality ? {patrolQuality:commitPatrolQuality(run,question,save.learningEngineV1?.owner)} : {}),
    earned:Math.min(board.v===1?40:4*board.solved,run.earned+charge),
    pending:undefined,study:undefined,cognitiveAssisted:undefined,cognitiveUnassessed:undefined,mazeProgress:undefined,turntableAngle:undefined,spatialInput:undefined,shareInput:undefined,gridMapInput:undefined,storyInput:undefined,tier2Input:undefined,
    diceOrigin:diceOrigin(run.diceOrigin,board) };
  return chargeGiantQuestion({...next,sugoroku:run.nextProgressSettings!==undefined
    ? useBoardDifficulty(finalized,run.nextProgressSettings??undefined):finalized});
}
/** Award once to the true long-route station, never to the optional visual boss. */
export function completeSugoroku(save: Save, random = Math.random, day = dayKey()): Save {
  const run = save.sugoroku;
  if (!run || run.board.phase !== 'complete' || save.sugorokuReward || dailyLimitReached(save, day)) return save;
  // Only a reachable post-boss state is eligible, including the variable
  // question count and the five platform extensions. Never reward a crossing.
  if (!readBoard(run.board) || save.journeyReadOnly || !consistentJourney(save)) return save;
  const ride=run.journeyRide;
  const settled=ride && settleJourney(save,ride);
  if (!settled && (ride!==undefined || save.journeyV1?.serial)) return save;
  const trip = station(save.distance);
  const arena = arenaFor(run);
  // A long route has a variable number of questions. Neither more rolls nor
  // faster answers can buy a better completion reward; the branch still counts.
  const base = run.board.v===1 ? Math.ceil(run.earned/3) : 5;
  // Older in-flight Boards finish on their own rules, but without a proof
  // ledger their one new prize uses the base grade. Prepaid queues are read
  // separately and never come through this transition.
  const modern=run.board.v===3&&!!run.spatialVersion&&run.spatialVersion>=6&&run.learningVersion===1&&!!run.patrolQuality;
  if (ride && !modern) return save;
  const tier=modern && save.learningEngineV1?patrolQualityTier(run,save.learningEngineV1.owner):0;
  const owner=ride?.owner??save.journeyV1?.owner??save.learningEngineV1?.owner;
  const { save: completed, ...reward } = completeMission(visit(save, arena),
    Math.min(8, base + run.board.energy + run.board.shards), random, day, trip,'no-capsules',owner,'board');
  const alreadyStamped=ride && (ride.tour==='night'?save.journeyV1?.nightSeals?.includes(ride.worldId):
    save.journeyV1?.daySeals.includes(ride.worldId)||save.journeyV1?.historicalSeals?.includes(ride.worldId));
  const observed=ride && settled && ride.mode==='frontier' && !alreadyStamped
    ? recordParentAnalyticsJourney(completed,ride.owner,day,'world',ride.worldId,ride.tour??'day') : completed;
  const next=chargeGiantSugorokuComplete(grantJourneyV100(observed,tier),run.board.solved);
  return { ...next, ...(settled ? {journeyV1:settled} : {}), sugoroku:undefined,
    sugorokuReward:{ ...reward, v:1, theme:run.theme, ...(ride ? {journeyRide:ride} : {}),
    atDistance:run.atDistance, tripDistance:trip.distance, phase:'theater', capsuleIndex:0,
    ...(ride?.eventVersion===1 && run.board.v===3 && run.board.events?.star ? {rideStar:true} : {}),
    qualityTier:tier } };
}
/** Used only for the real user's confirmed gate, never a render probe or replay. */
export function acknowledgeParentAnalyticsGate(save:Save,owner:PilotId,gate:PendingGate,day=dayKey()):Save {
  const ready=acknowledgeGate(save,owner,gate);
  return ready===save?save:recordParentAnalyticsJourney(ready,owner,day,'gate',gate.from,gate.tour??'day');
}
export function visualSugorokuBoss(reward: SugorokuReward): Station {
  const original = station(reward.tripDistance);
  // The wanted campaign still selects the pilot encounter independently.
  // This cast is presentation-only; the earned card came from station().
  if (reward.journeyRide) return { ...original, boss:true, enemy:worlds[reward.journeyRide.worldId].enemy };
  return original.boss ? original : { ...original, boss:true, enemy:bossCard(original.line, false) };
}
