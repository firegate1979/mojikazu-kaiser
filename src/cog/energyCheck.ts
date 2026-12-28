import {cogForms,type CogForm} from './protocol';
import type {Save} from '../game/save';

const dayMs=86400000;
export type EnergyCheckReceipt={day:string;cycle:number};
export function energyCheckDate(now=Date.now()) {
  const jst=new Date(now+9*3600000);
  return {day:jst.toISOString().slice(0,10), minute:jst.getUTCHours()*60+jst.getUTCMinutes()};
}
export function readEnergyCheckReceipt(raw:unknown):EnergyCheckReceipt|undefined {
  if (!raw || typeof raw!=='object') return;
  const {day,cycle}=raw as Partial<EnergyCheckReceipt>;
  if (typeof day==='string'&&/^20\d\d-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&
      new Date(day).toISOString().slice(0,10)===day&&typeof cycle==='number'&&Number.isSafeInteger(cycle)&&cycle>=1) return {day,cycle};
}
export function energyCheckOffer(save:Save, skipped:string|undefined, now=Date.now()):CogForm|undefined {
  const {day,minute}=energyCheckDate(now);
  if (minute<6*60||minute>=19*60+30||skipped===day) return;
  if (save.plays<1 && (save.giantEnergy?.charge??0)<10 &&
      Object.values(save.brainStats).reduce((n,record)=>n+record.seen,0)<10) return;
  const done=save.energyCheckV1;
  if (done&&Date.parse(day)-Date.parse(done.day)<14*dayMs) return;
  return cogForms[(done?.cycle??0)%cogForms.length];
}
