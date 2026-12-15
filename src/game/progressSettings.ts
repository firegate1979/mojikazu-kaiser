/** Parent choices change what is offered, never earned history or the other pilot. */
export const PROGRESS_THEMES=['numbers','compose','share','gridMap','story','balance','fold','letters','mora','maze','dots','tangram','bridge','camera','turntable','cargo','shape','pattern','scan','memory'] as const;
export type ProgressTheme=typeof PROGRESS_THEMES[number];
export type ProgressLevel=1|2|3|4;
export type ProgressChoice='auto'|ProgressLevel;
export type ProgressPreset='first'|'auto'|'challenge';
export type ProgressSettings={preset:ProgressPreset; perTheme?:Partial<Record<ProgressTheme,ProgressChoice>>;route?:number};

const presetIs=(x:unknown):x is ProgressPreset=>x==='first'||x==='auto'||x==='challenge';
const choiceIs=(x:unknown):x is ProgressChoice=>x==='auto'||x===1||x===2||x===3||x===4;
const routeIs=(x:unknown):x is number=>typeof x==='number'&&Number.isInteger(x)&&x>=0&&x<=39;
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function readProgressSettings(value:unknown):ProgressSettings|undefined {
  if(!obj(value)||!presetIs(value.preset)) return;
  const input=obj(value.perTheme)?value.perTheme:{};
  const perTheme:NonNullable<ProgressSettings['perTheme']>={};
  for(const k of PROGRESS_THEMES) {
    const c=input[k];
    if(choiceIs(c)) perTheme[k]=c;
  }
  return {preset:value.preset,perTheme,...(routeIs(value.route)?{route:value.route}:{})};
}
const initial:ProgressSettings={preset:'auto',perTheme:{}};
export function progressThemeChoice(settings:ProgressSettings|undefined,kind:ProgressTheme):ProgressChoice {
  const requested=settings?.perTheme?.[kind];
  if(choiceIs(requested)) return requested;
  if(settings?.preset==='first') return 1;
  if(settings?.preset==='challenge') {
    return kind==='numbers'||kind==='letters'||kind==='shape'||kind==='pattern'||kind==='scan' ? 3 : 2;
  }
  return 'auto';
}
export function progressLevel(settings:ProgressSettings|undefined,kind:ProgressTheme):ProgressLevel|undefined {
  const c=progressThemeChoice(settings,kind);
  return c==='auto'?undefined:c;
}
/** Reset theme overrides when changing the whole-journey preset, but keep route choice. */
export function setProgressPreset(s:ProgressSettings|undefined,preset:ProgressPreset):ProgressSettings {
  return {preset,perTheme:{},...(routeIs(s?.route)?{route:s.route}:{})};
}
export function setProgressTheme(s:ProgressSettings|undefined,theme:ProgressTheme,level?:ProgressChoice):ProgressSettings {
  const base=s??initial;
  return {...base,perTheme:{...base.perTheme,[theme]:level??'auto'}};
}
export function setProgressRoute(s:ProgressSettings|undefined,route?:number):ProgressSettings {
  const {route:_previous,...base}=s??initial;
  return routeIs(route)?{...base,route}:base;
}
export const routeLimit=(earned:number,s?:ProgressSettings):number=>routeIs(s?.route)?s.route:earned;
/** With no manual override, keep the original lap / all stations replay rule. */
export function routeAllows(distance:number,earned:number,settings?:ProgressSettings) {
  if(!Number.isSafeInteger(distance)||distance<0) return false;
  if(routeIs(settings?.route)) return distance<=settings.route;
  return distance<=earned;
}
export const withRouteLimit=(earned:number,s?:ProgressSettings)=>routeLimit(earned,s);
/** A routing choice never changes a generated question. */
export function questionSettings(s:ProgressSettings|undefined):ProgressSettings|undefined {
  if(!s) return;
  if(PROGRESS_THEMES.every(k=>progressLevel(s,k)===undefined)) return;
  return {preset:s.preset,perTheme:{...s.perTheme}};
}
