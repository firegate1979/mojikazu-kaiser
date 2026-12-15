import {expect,it} from 'vitest';
import {PROGRESS_THEMES, progressLevel, readProgressSettings, routeAllows, routeLimit,
  setProgressPreset,setProgressTheme,setProgressRoute} from './progressSettings';

it('applies the preset and a genuinely automatic theme without crossing into another slot',()=>{
  const a=setProgressPreset(undefined,'first');
  expect(PROGRESS_THEMES.map(k=>progressLevel(a,k))).toEqual(PROGRESS_THEMES.map(()=>1));
  const b=setProgressTheme(a,'camera',4);
  expect(progressLevel(a,'camera')).toBe(1);
  expect(progressLevel(b,'camera')).toBe(4);
  expect(progressLevel(setProgressTheme(b,'camera'),'camera')).toBeUndefined();
  const preset=setProgressPreset(setProgressRoute(b,26),'challenge');
  expect(progressLevel(preset,'camera')).toBe(2);
  expect(progressLevel(preset,'letters')).toBe(3);
  expect(routeLimit(9,preset)).toBe(26);
  expect(routeAllows(27,99,preset)).toBe(false);
  expect(routeLimit(9,setProgressRoute(preset))).toBe(9);
});

it('cleans unsafe values and ignores unknown themes and forged stations',()=>{
  const raw=JSON.parse('{"preset":"auto","route":40,"perTheme":{"bridge":4,"camera":0,"letters":"auto","unrelated":1,"__proto__":{"camera":4}}}');
  expect(readProgressSettings(raw)).toEqual({preset:'auto',perTheme:{bridge:4,letters:'auto'}});
  expect(readProgressSettings({preset:'wrong',route:11})).toBeUndefined();
  expect(routeAllows(-1,15)).toBe(false);
});
