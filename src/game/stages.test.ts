import { expect, test, vi } from 'vitest';
import { Mesh, ShaderMaterial, Texture } from 'three';
import { disposeTree } from '../three/geometry';
import { newSave, readSave, withToday } from './save';
import { station, rivalStage } from './routes';
import { bossHome, dayKey, stageFor, todayStage, visit } from './stages';

test('local Sunday through Saturday', () => {
  expect(Array.from({length:7},(_,i) => todayStage(new Date(2026,11,13+i))))
    .toEqual(['sky','city','volcano','ocean','glacier','galaxy','canyon']);
});
test('automatic boss destinations and rival palette', () => {
  expect(bossHome).toEqual({10:'ocean',11:'sky',15:'canyon',16:'city',20:'volcano',21:'glacier',25:'galaxy',26:'galaxy',32:'galaxy'});
  for (let i=4;i<40;i+=5) expect(stageFor({},station(i))).toBe(bossHome[station(i).enemy]);
  expect(stageFor({},rivalStage)).toBe('dark-orbit');
});
test('manual picks override even bosses until local midnight', () => {
  const now = new Date(2026,11,14,23,59), next = new Date(2026,11,15);
  const save = {...newSave(),day:dayKey(now),stagePick:{day:dayKey(now),id:'glacier' as const}};
  for (const i of [0,4]) expect(stageFor(save,station(i),now)).toBe('glacier');
  expect(stageFor(save,rivalStage,now)).toBe('dark-orbit');
  expect(stageFor(save,station(0),next)).toBe('volcano');
  expect(stageFor(save,station(4),next)).toBe('ocean');
  expect(withToday(save,dayKey(next)).stagePick).toBeUndefined();
});
test('visits are unique and invalid or expired picks are removed', () => {
  const read = (id: unknown,day = dayKey()) => readSave({getItem: () => JSON.stringify({
    stagePick:{day,id}, seenStages:['sky',0,'sky','moon',null],
  })});
  expect(read('city').stagePick?.id).toBe('city');
  expect(read('city','old').stagePick).toBeUndefined();
  expect(read('bad').stagePick).toBeUndefined();
  expect(visit(visit(read(null),'ocean'),'ocean').seenStages).toEqual(['sky','ocean']);
});
test('shader texture arrays and structs are released once', () => {
  const tex = new Texture(), dispose = vi.spyOn(tex,'dispose');
  const mesh = new Mesh(undefined,new ShaderMaterial({uniforms:{maps:{value:[tex,{alias:tex}]}}}));
  disposeTree(mesh);
  expect(dispose).toHaveBeenCalledTimes(1);
});
