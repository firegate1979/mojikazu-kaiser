import {foundationMode, foundationModes, foundationStage, newFoundation, readFoundation} from '../../../../src/learning/foundation';
import {foundationDomains, readFoundationCommands, type FoundationCommands} from '../../../../src/learning/foundationRemote';
import {familiarKana, kanaStart} from '../../../../src/learning/kanaFoundation';
import {kanaLetters} from '../../../../src/learning/kanaDictionary';
import {quantityStage, quantityStart} from '../../../../src/learning/quantity';
import {kotobaTopicLines} from '../../../../src/learning/kotobaTopics';
import {jstDay} from './cog-report';
import {reject} from '../sync';
import type {DB} from '../types';

type Pilot = 'ao'|'riku';
export async function loadFoundationCommands(db:DB, slot:Pilot): Promise<FoundationCommands> {
  const row = await db.prepare("SELECT doc FROM save_parts WHERE slot=? AND part='learn'").bind(slot).first<{doc:string}>();
  return readFoundationCommands(row ? JSON.parse(row.doc)?.foundationCommands : undefined);
}

export async function saveFoundationCommand(db:DB, body:Record<string,unknown>) {
  const {slot,domain,mode} = body;
  if (Object.keys(body).length !== 3 || (slot !== 'ao' && slot !== 'riku') ||
      typeof domain !== 'string' || typeof mode !== 'string' ||
      !foundationDomains.some(d => d === domain) || !foundationModes.some(m => m === mode)) reject();
  const path = '$.foundationCommands.' + domain;
  await db.prepare(`INSERT INTO save_parts(slot,part,doc,etag,bytes,revision)
    VALUES (?,'learn',json_set('{}',?,json_object('mode',?,'revision',1)),'',0,1)
    ON CONFLICT(slot,part) DO UPDATE SET revision=save_parts.revision+1,
      doc=json_set(save_parts.doc,?,json_object('mode',?,'revision',save_parts.revision+1))`)
    .bind(slot,path,mode,path,mode).run();
  return {ok:true};
}

export async function foundationOverview(db:DB) {
  const rows = await db.prepare("SELECT slot,part,doc FROM save_parts WHERE slot IN ('ao','riku') AND part IN ('core','learn')")
    .all<{slot:Pilot;part:'core'|'learn';doc:string}>();
  return Object.fromEntries((['ao','riku'] as const).map(slot => {
    const core = rows.results.find(r => r.slot === slot && r.part === 'core');
    const learn = rows.results.find(r => r.slot === slot && r.part === 'learn');
    const state = readFoundation(core && JSON.parse(core.doc)?.foundationV1,slot);
    const effective = state ?? newFoundation(slot);
    const commands = readFoundationCommands(learn && JSON.parse(learn.doc)?.foundationCommands);
    const kana = effective.kanaProgress ?? kanaStart;
    const familiar = familiarKana(kana);
    return [slot, {hasProgress:!!state, fill:foundationStage(effective,'numbers'),
      numbers:quantityStage(effective.quantity ?? quantityStart,foundationMode(effective,slot,'numbers')),
      kana:foundationStage(effective,'kana'), familiar,
      ...(slot==='ao'?{kotobaToday:kotobaTopicLines(effective.days?.[jstDay(Date.now())]?.topics)}:{}),
      practicing:kanaLetters.filter(k => kana.letters[k] && !familiar.includes(k)),
      controls:Object.fromEntries(foundationDomains.map(d => {
        const command = commands[d];
        return [d,{mode:effective.policy[d], ...(command ? {requested:command.mode,
          status:(effective.remote?.[d] ?? 0) < command.revision ? 'pending' : 'applied'} : {})}];
      }))}];
  }));
}
