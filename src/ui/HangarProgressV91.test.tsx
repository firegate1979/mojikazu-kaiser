// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { grantPatrol, progression, battleStats, voucherChoices, voucherDrop, redeemVoucher } from '../game/progressionV91';
import { newSave, type Save } from '../game/save';
import { HangarProgressV91 } from './HangarProgressV91';
import { Parent } from './Parent';

vi.mock('../audio/sound',()=>({sound:{say:vi.fn(),effect:vi.fn()}}));

let host:HTMLElement;
let root:ReturnType<typeof createRoot>;
const button=(field:string)=>host.querySelector<HTMLButtonElement>('[data-'+field+']')!;
const tap=(field:string)=>act(()=>button(field).click());
const voucher=vi.fn(), pose=vi.fn();
let current:Save;
function render(s:Save) {
  current=s;
  const draw=()=>root.render(<HangarProgressV91 save={current} update={change=>{
    current=change(current);
    draw();
    return current;
  }} onPose={pose} onVoucher={voucher}/>);
  act(draw);
}
const meter=(id:string,modal=false)=>{
  const selector=modal?'[data-compare]':'[data-hangar-meters]';
  const meter=host.querySelector<HTMLElement>(selector+' [data-meter="'+id+'"]')!;
  return [Number(meter.dataset.before),Number(meter.dataset.after)];
};
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  host=document.createElement('main');
  document.body.append(host);
  root=createRoot(host);
  pose.mockClear();voucher.mockClear();
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe('格納庫の実測メーターと整備',()=>{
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
  it('不足時・最大Lvでは支払わず、見るだけでは装備も変わらない',()=>{
    const old={...newSave(),stars:{'weapon:1':4 as const}};
    render(old);
    tap('workshop-open');
    expect(button('tune').disabled).toBe(true);
    tap('weapon-next');
    expect(meter('ap',true)).toEqual([4,7]);
    expect(current.robot.weapon).toBe(0);
    tap('workshop-equip');
    expect(current.robot.weapon).toBe(1);
    expect(meter('ap')).toEqual([4,7]);
    expect(button('tune')).toBeNull();
    expect(host.textContent).not.toMatch(/\p{Script=Han}/u);
    tap('workshop-close');
    expect(progression(current).cores).toBe(0);
  });
  it('整備前に実際の上昇幅を予告し、押し直しで2段階を一度に消費しない',()=>{
    const s=grantPatrol(grantPatrol(newSave(),2),2);
    render(s);
    expect(progression(current).cores).toBe(6);
    tap('workshop-open');
    expect(meter('ap',true)).toEqual([6,7]);
    const tune=button('tune');
    act(()=>{ tune.click(); tune.click(); });
    expect(button('workshop-applied')?.textContent).toContain('★ → ★★');
    expect(host.textContent).not.toMatch(/XP|Lv|コア|チャージ|[0-9]/);
    expect(progression(current).cores).toBe(4);
    expect(pose).toHaveBeenCalledTimes(1);
    expect(meter('ap')).toEqual([6,7]);
    expect(meter('ap',true)).toEqual([6,7]);
    expect(host.textContent).not.toMatch(/\p{Script=Han}/u);
    tap('workshop-close');
    expect(button('workshop')).toBeNull();
    expect(button('hangar-voucher')).toBeTruthy();
    tap('hangar-voucher');
    expect(voucher).toHaveBeenCalledTimes(1);
  });
  it('券を使った後でも結果を閉じるまではカプセルに戻れる',()=>{
    const s=grantPatrol(grantPatrol(newSave(),2),1);
    const selected=voucherChoices(s)[0];
    const drop=voucherDrop(s,selected)!;
    render({...redeemVoucher(s,selected),voucherRevealV91:{serial:selected.serial,drop}});
    expect(progression(current).vouchers).toBe(0);
    expect(button('hangar-voucher').textContent).toContain('あける');
    tap('hangar-voucher');
    expect(voucher).toHaveBeenCalledTimes(1);
    render({...current,voucherRevealV91:undefined});
    expect(button('hangar-voucher')).toBeNull();
  });
  it('保護者ゲート内だけの発券設定で、獲得済みコア・券を減らさない',()=>{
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
    expect(button('parent-ledger').textContent).toMatch(/8 XP.*整備コア 5個.*ガチャ券 1枚/);
    tap('parent-acceleration');
    expect(progression(current)).toMatchObject({acceleration:false,cores:5,vouchers:1});
    expect(progression(start).acceleration).toBe(true);
    expect(host.textContent).not.toContain('レジェンドが届きます');
  });
});
