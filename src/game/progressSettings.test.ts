import {expect,it} from 'vitest';
import {PROGRESS_THEMES, progressLevel, progressThemeChoice, questionSettings, readProgressSettings, routeAllows, routeLimit,
  setProgressPreset,setProgressTheme,setProgressRoute} from './progressSettings';
import {newPilotSave, persistPilotSave, pilotSaveKey, readPilotSave} from './pilotProfiles';
import {saveKey} from './save';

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

it('resolves both new spatial themes under presets, all explicit levels and genuine automatic mode',()=>{
  const themes=['turntable','cargo'] as const;
  expect(PROGRESS_THEMES).toHaveLength(18);
  for(const theme of themes) {
    for(const [preset,expected] of [['first',1],['challenge',2],['auto','auto']] as const) {
      const initial=setProgressRoute(setProgressPreset(undefined,preset),27);
      expect(progressThemeChoice(initial,theme)).toBe(expected);
      const sibling=themes.find(k=>k!==theme)!;
      for(const level of [1,2,3,4] as const) {
        const override=setProgressTheme(initial,theme,level);
        expect(progressThemeChoice(override,theme)).toBe(level);
        expect(progressThemeChoice(override,sibling)).toBe(expected);
        expect(routeLimit(3,override)).toBe(27);
        expect(questionSettings(override)).toEqual({preset,perTheme:{[theme]:level}});
      }
      const automatic=setProgressTheme(initial,theme);
      expect(progressLevel(automatic,theme)).toBeUndefined();
      expect(readProgressSettings(automatic)?.perTheme?.[theme]).toBe('auto');
      expect(setProgressPreset(automatic,preset)).toEqual(initial);
    }
  }
  expect(readProgressSettings({preset:'auto',perTheme:{turntable:3,cargo:'4'}})?.perTheme).toEqual({turntable:3});
});

it('treats the new sharing theme as an ordinary independent preset override',()=>{
  for(const [preset,defaultLevel] of [['first',1],['challenge',2],['auto','auto']] as const) {
    const settings=setProgressRoute(setProgressTheme(setProgressPreset(undefined,preset),'compose',3),21);
    expect(progressThemeChoice(settings,'share')).toBe(defaultLevel);
    for(const level of [1,2,3,4] as const) {
      const chosen=setProgressTheme(settings,'share',level);
      expect(progressLevel(chosen,'share')).toBe(level);
      expect(progressLevel(chosen,'compose')).toBe(3);
      expect(routeLimit(9,chosen)).toBe(21);
      expect(questionSettings(chosen)?.perTheme?.share).toBe(level);
      expect(readProgressSettings(JSON.parse(JSON.stringify(chosen)))).toEqual(chosen);
    }
    const automatic=setProgressTheme(settings,'share');
    expect(progressLevel(automatic,'share')).toBeUndefined();
    expect(questionSettings(automatic)?.perTheme?.share).toBe('auto');
    expect(setProgressPreset(automatic,preset)).toEqual({preset,perTheme:{},route:21});
  }
  expect(readProgressSettings({preset:'challenge',route:40,perTheme:{share:4.5,compose:3}}))
    .toEqual({preset:'challenge',perTheme:{compose:3}});
});

it('round-trips old and new settings through the selected pilot without duplicating or migrating history',()=>{
  const slots=new Map<string,string>();
  const storage={getItem:(k:string)=>slots.get(k)??null, setItem:(k:string,v:string)=>{slots.set(k,v);}};
  const legacySource=JSON.stringify({...newPilotSave('ao'),distance:19,progressSettings:{preset:'first',route:18}});
  storage.setItem(saveKey,legacySource);
  const ao={...newPilotSave('ao'),distance:14,numbers:{'3':2},progressSettings:{
    preset:'challenge' as const,route:39,perTheme:{bridge:3 as const,letters:'auto' as const}
  },spatialScores:{bridge:{level:1 as const,seen:4,first:3,recent:[true,true,false,true]}}};
  const riku={...newPilotSave('riku'),distance:10,progressSettings:{preset:'first' as const,route:6}};
  expect(persistPilotSave('ao',ao,storage)).toBe(true);
  expect(persistPilotSave('riku',riku,storage)).toBe(true);
  const beforeAo=storage.getItem(pilotSaveKey('ao'));
  const beforeRiku=storage.getItem(pilotSaveKey('riku'));

  const fromOld=readPilotSave('ao',storage);
  expect(fromOld.progressSettings).toEqual(ao.progressSettings);
  expect(fromOld.spatialScores).toEqual(ao.spatialScores);
  expect(storage.getItem(pilotSaveKey('ao'))).toBe(beforeAo);
  expect(progressLevel(fromOld.progressSettings,'turntable')).toBe(2);
  expect(progressLevel(fromOld.progressSettings,'cargo')).toBe(2);
  expect(routeAllows(39,fromOld.distance,fromOld.progressSettings)).toBe(true);
  expect(routeAllows(40,fromOld.distance,fromOld.progressSettings)).toBe(false);

  expect(fromOld.progressSettings?.perTheme?.share).toBeUndefined();
  const settings=setProgressTheme(setProgressTheme(setProgressTheme(fromOld.progressSettings,'cargo',4),'turntable'),'share',3);
  expect(persistPilotSave('ao',{...fromOld,progressSettings:settings},storage)).toBe(true);
  const after=readPilotSave('ao',storage);
  expect(after.progressSettings).toEqual({...ao.progressSettings,perTheme:{...ao.progressSettings.perTheme,cargo:4,turntable:'auto',share:3}});
  expect(after.distance).toBe(ao.distance);
  expect(after.numbers).toEqual(ao.numbers);
  expect(after.spatialScores).toEqual(ao.spatialScores);
  expect(routeLimit(after.distance,after.progressSettings)).toBe(39);
  expect(storage.getItem(pilotSaveKey('riku'))).toBe(beforeRiku);
  expect(readPilotSave('riku',storage).progressSettings).toEqual({...riku.progressSettings,perTheme:{}});
  expect(storage.getItem(saveKey)).toBe(legacySource);
});
