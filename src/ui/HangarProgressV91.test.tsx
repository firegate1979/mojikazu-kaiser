// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { grantPatrol, progression, battleStats, voucherChoices, voucherDrop, redeemVoucher } from '../game/progressionV91';
import { grantJourneyV100 } from '../game/autoGachaV100';
import { newSave, type Save } from '../game/save';
import { HangarProgressV91 } from './HangarProgressV91';
import { Parent } from './Parent';

vi.mock('../audio/sound',()=>({sound:{say:vi.fn(),effect:vi.fn()}}));

let host:HTMLElement;
let root:ReturnType<typeof createRoot>;
const button=(field:string)=>host.querySelector<HTMLButtonElement>('[data-'+field+']')!;
const tap=(field:string)=>act(()=>button(field).click());
let current:Save;
function render(s:Save) {
  current=s;
  act(()=>root.render(<HangarProgressV91 save={s}/>));
}
const meter=(id:string)=>{
  const meter=host.querySelector<HTMLElement>('[data-hangar-meters] [data-meter="'+id+'"]')!;
  return [Number(meter.dataset.before),Number(meter.dataset.after)];
};
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  host=document.createElement('main');
  document.body.append(host);
  root=createRoot(host);
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe('格納庫の実測メーターと保護者の旧記録',()=>{
  it('比較は装着時だけ更新。武器・盾・チャージを操縦と同じ単位で示す',()=>{
    const s=newSave();
    render(s);
    const strong={...s,owned:[...s.owned,'weapon:4','wing:5','head:5','shield:5'],
      robot:{...s.robot,weapon:4,wing:5,head:5,shield:5}};
    render(strong);
    const before=battleStats(s), after=battleStats(strong);
    for(const id of ['ap','shield','charge'] as const) {
      expect(meter(id)).toEqual([before[id],after[id]]);
      expect(after[id]).toBeGreaterThan(before[id]);
    }
    render({...strong,tests:1});
    expect(meter('ap')).toEqual([before.ap,after.ap]);
    render(s);
    expect(meter('ap')).toEqual([after.ap,before.ap]);
  });
  it('旧版の報酬・未開封品は保存するが、子どもの整備・引き換え操作はない',()=>{
    const s=grantPatrol(grantPatrol(newSave(),2),1);
    const selected=voucherChoices(s)[0];
    const drop=voucherDrop(s,selected)!;
    const redeemed={...redeemVoucher(s,selected), voucherRevealV91:{serial:selected.serial,drop}};
    for(const slot of [s,redeemed,grantJourneyV100(s,2)]) {
      const snapshot=JSON.stringify(slot);
      render(slot);
      for(const field of ['workshop-open','workshop','tune','hangar-voucher']) expect(button(field)).toBeNull();
      expect(host.textContent).not.toMatch(/XP|Lv|コア|チャージ|[0-9]|けん|ガチャ|せいび|🔧|🎫/);
      expect(button('dummy-open').querySelector('[data-play-cue=target]')).toBeTruthy();
      tap('dummy-open');
      tap('dummy-close');
      expect(JSON.stringify(slot)).toEqual(snapshot);
    }
  });
  it('機体レベルの自動成長も実際の強さと星印で反映する',()=>{
    const s=newSave(), next=grantJourneyV100(s,2);
    render(s);
    render(next);
    expect(meter('ap')).toEqual([battleStats(s).ap,battleStats(next).ap]);
    expect(host.querySelector('.v100-rank small')?.textContent).toBe('★★');
    expect(host.textContent).not.toMatch(/\p{Script=Han}/u);
  });
  it('保護者ゲートでのみ旧版のコア・券を参照できる。新ルールは加速設定なし',()=>{
    const start=grantPatrol(grantPatrol(newSave(),2),1);
    function Gate(){
      const [slot,set]=useState(start);
      current=slot;
      return <Parent save={slot} update={set}/>;
    }
    act(()=>root.render(<Gate/>));
    expect(button('parent-acceleration')).toBeNull();
    const input=host.querySelector<HTMLInputElement>('#gate-answer')!;
    const [a,b]=host.querySelector('.gate label')!.textContent!.match(/\d+/g)!.map(Number);
    act(()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,String(a*b));
      input.dispatchEvent(new Event('input',{bubbles:true}));
    });
    act(()=>host.querySelector<HTMLFormElement>('form.gate')!.requestSubmit());
    expect(button('parent-ledger').textContent).toMatch(/8 XP.*自動ガチャ：0回/);
    expect(button('parent-legacy-rewards').textContent).toMatch(/整備コア 5個.*ガチャ券 1枚/);
    expect(button('parent-rewards').textContent).toMatch(/勝敗にかかわらず.*金以上.*虹/);
    expect(button('parent-rewards').querySelector('button,input,select')).toBeNull();
    expect(button('parent-acceleration')).toBeNull();
    expect(progression(current)).toEqual(progression(start));
    expect(host.textContent).not.toContain('レジェンドが届きます');
  });
});
