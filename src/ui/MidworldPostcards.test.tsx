import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { newSave } from '../game/save';
import { JourneyGate } from './JourneyGate';
import { GatePostcard } from './GatePostcard';

const pure=()=>undefined;
test('new destination clues, each on an illustrated postcard',()=>{
  const images=(['abyss','toy','desert'] as const).map(world=>renderToStaticMarkup(<GatePostcard world={world}/>));
  expect(new Set(images).size).toBe(3);
  for(const image of images) expect(image).toContain('data-gate-cameo');
  const change=renderToStaticMarkup(<GatePostcard world="snow" from="desert"/>);
  expect(change).toContain('gate95-grain');
  expect(change).toContain('gate95-flake');
  expect(renderToStaticMarkup(<GatePostcard world="snow" from="city"/>)).not.toContain('gate95-grain');
  expect(renderToStaticMarkup(<GatePostcard world="city" from="toy"/>)).toContain('gate95-toy-clock');
  expect(renderToStaticMarkup(<GatePostcard world="city" from="volcano"/>)).not.toContain('gate95-toy-clock');
});

test('replay is distinguishable and stays contained; a pinned mismatch can leave safely',()=>{
  const save=newSave();
  const gate={owner:'ao',serial:3,from:'volcano',to:'abyss',kind:'next'} as const;
  const replay=renderToStaticMarkup(<JourneyGate gate={gate} save={save} reduced replay onHome={pure} onNext={pure}/>);
  expect(replay).toContain('data-gate-replay="true"');
  expect(replay).toContain('ちずに もどる');
  expect(replay).toContain('とびらの さきは、しんかいトンネルだ！');
  const legacy=renderToStaticMarkup(<JourneyGate gate={gate} save={save} reduced homeOnly onHome={pure} onNext={pure}/>);
  expect(legacy).not.toContain('data-gate-next');
  expect(legacy).toContain('きちにかえる');
  expect(legacy).not.toContain('つぎは、');
});
