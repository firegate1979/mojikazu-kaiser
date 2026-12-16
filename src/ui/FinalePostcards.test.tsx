import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import type { PendingGate } from '../game/journeyV1';
import { newSave } from '../game/save';
import { GatePostcard } from './GatePostcard';
import { JourneyGate } from './JourneyGate';

const stay=()=>{};
const moon:PendingGate={owner:'ao',serial:11,from:'moon',kind:'finale'};
const render=(gate:PendingGate,replay=false)=>renderToStaticMarkup(<JourneyGate gate={gate} save={newSave()} reduced replay={replay} onHome={stay} onNext={stay}/>);
test('the day finale has an eleven-star return ceremony and offers a choice, not a forced ride',()=>{
  const html=render(moon);
  expect(html).toContain('data-lunar-finale="true"');
  expect(html).toContain('ほしぞらごうの きっぷだよ！');
  expect(html).toContain('ほしぞらごうへ');
  expect(html).toContain('きちにかえる');
  const route=html.match(/data-return-route=""[^>]*>(.*?)<\/g>/)?.[1] ?? '';
  expect(route.match(/<circle/g)).toHaveLength(11);
  for(const tag of ['data-return-dish','data-return-beacon','data-return-ticket'])expect(html).toContain(tag);
});
test('night closure and replay are not daytime ticket CTA; legacy space remains separate',()=>{
  const night=render({...moon,tour:'night'});
  expect(night).toContain('ほしぞらを たびしたよ！');
  expect(night).not.toContain('ほしぞらごうへ');
  expect(render(moon,true)).toContain('ちずに もどる');
  expect(render({...moon,serial:9,from:'space'})).not.toContain('data-lunar-finale');
});
test('the rocket reveals the ring only on that transition, the moon and sky have separate postcards',()=>{
  const markup=(from:'skyrail'|'space',world:'skyrail'|'space'|'moon')=>renderToStaticMarkup(<GatePostcard from={from} world={world}/>);
  expect(markup('skyrail','space')).toContain('data-rocket-preview');
  expect(markup('space','moon')).not.toContain('data-rocket-preview');
  expect(markup('space','moon')).not.toBe(markup('space','skyrail'));
});
