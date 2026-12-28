import {bodyOf,fields,reject} from '../sync';
import type {DB,Env} from '../types';
import {cogSlots,estimateProfile,jstPeriod,validBirthYm,type CogSlot,type CogProfile} from './cog-estimator';
import {loadCogReports} from './cog-report';

type SaveRow = {slot:CogSlot;reset_epoch:number;revision:number;doc:string|null};
type Setting = {slot:CogSlot;birth_ym:string|null;updated_at:number};
type Snapshot = {slot:CogSlot;period:string;reset_epoch:number;source:'passive'|'combined';summary_json:string;computed_at:number};

export const cogPath = '/parent-api/v2/cog';
export const cogSettingsPath = cogPath+'/settings';
export const cogEnabled = (env:Env) => env.COG_PROFILE_ENABLED!=='false';

function parse(value:string|null|undefined):unknown {
  try { return value ? JSON.parse(value) : null; } catch { return null; }
}
function snapshotSummary(profile:CogProfile) {
  return JSON.stringify({
    v:1,
    areas:profile.areas.map(({domain,tier,band,independent,trials})=>({domain,tier,band,independent,trials})),
    retained:Object.fromEntries(profile.milestones.map(m=>[m.id,m.retained])),
    ...(profile.experience ? {touched:profile.milestones.find(m=>m.id==='words')?.practicing ?? 0} : {}),
  });
}

async function calculate(db:DB, now:number) {
  const core = db.prepare(`SELECT s.slot,s.reset_epoch,s.revision,p.doc FROM save_slots s
    LEFT JOIN save_parts p ON p.slot=s.slot AND p.part='core'`);
  const settings = db.prepare('SELECT slot,birth_ym,updated_at FROM cog_parent_settings');
  // Read the two inputs in one snapshot when possible. Before 0004, the core
  // query still works. Legacy dashboard projections lack exact I/N and are
  // intentionally treated as still collecting observations.
  let saves:SaveRow[] = [], settingsRows:Setting[] = [], canWrite = false;
  try {
    const [saveResult,settingResult] = await db.batch<SaveRow|Setting>([core,settings]);
    saves = saveResult.results as SaveRow[];
    settingsRows = settingResult.results as Setting[];
    canWrite = saveResult.success && settingResult.success;
  } catch {
    try { saves=(await core.all<SaveRow>()).results; } catch { /* No v2 save tables yet. */ }
  }
  const period = jstPeriod(now);
  const reports=await loadCogReports(db,now,new Map(saves.map(s=>[s.slot,s.reset_epoch])));
  const profiles = cogSlots.map(slot=>{
    const save = saves.find(s=>s.slot===slot);
    const setting = settingsRows.find(s=>s.slot===slot);
    const birthYm = validBirthYm(setting?.birth_ym) ? setting.birth_ym : null;
    return {save,setting,profile:{...estimateProfile(slot,parse(save?.doc),birthYm,now,reports[slot]),birthYm,resetEpoch:save?.reset_epoch ?? 0}};
  });
  if (canWrite) {
    try {
      await db.batch(profiles.map(({profile,save,setting})=>db.prepare(`
        INSERT OR REPLACE INTO cog_snapshots(slot,period,reset_epoch,source,summary_json,computed_at)
        SELECT ?,?,?,?, ?,?
        WHERE COALESCE((SELECT revision FROM save_slots WHERE slot=?),-1)=?
          AND COALESCE((SELECT reset_epoch FROM save_slots WHERE slot=?),0)=?
          AND COALESCE((SELECT updated_at FROM cog_parent_settings WHERE slot=?),0)=?
          AND (SELECT birth_ym FROM cog_parent_settings WHERE slot=?) IS ?
          AND NOT EXISTS (
            SELECT 1 FROM cog_snapshots WHERE slot=? AND period=? AND computed_at>?
          )`).bind(profile.slot,period,profile.resetEpoch,profile.source,snapshotSummary(profile),now,
        profile.slot,save?.revision ?? -1,profile.slot,profile.resetEpoch,
        profile.slot,setting?.updated_at ?? 0,profile.slot,setting?.birth_ym ?? null,profile.slot,period,now)));
    } catch { /* Optional persistence must not prevent a current estimate. */ }
  }
  return {period,profiles:profiles.map(r=>r.profile)};
}

export async function updateCogSnapshots(env:Env, now:number) {
  if (cogEnabled(env)) await calculate(env.DB,now);
}

export async function cogParent(request:Request, env:Env, settings:boolean, now=Date.now()) {
  if (!cogEnabled(env)) reject(404);
  if (settings) {
    const {body} = await bodyOf(request,128);
    fields(body,'slot','birthYm');
    const {slot,birthYm} = body;
    if (!cogSlots.some(s=>s===slot) || (birthYm!==null && !validBirthYm(birthYm))) reject();
    await env.DB.prepare(`INSERT INTO cog_parent_settings(slot,birth_ym,updated_at) VALUES(?,?,?)
      ON CONFLICT(slot) DO UPDATE SET birth_ym=excluded.birth_ym,updated_at=excluded.updated_at`)
      .bind(slot as CogSlot,birthYm,now).run();
  }
  const current = await calculate(env.DB,now);
  let snapshots:(Omit<Snapshot,'summary_json'> & {summary:unknown})[] = [];
  try {
    const stored = await env.DB.prepare(`SELECT slot,period,reset_epoch,source,summary_json,computed_at
      FROM cog_snapshots ORDER BY period DESC,slot`).all<Snapshot>();
    snapshots = stored.results.map(({summary_json,...row})=>({...row,summary:parse(summary_json)}));
  } catch { /* 0004 may not have been applied. */ }
  return Response.json({...current,snapshots});
}
