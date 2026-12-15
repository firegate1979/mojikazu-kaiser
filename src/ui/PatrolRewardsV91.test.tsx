// @vitest-environment jsdom
import { act, StrictMode, type ReactElement } from 'react';
import { sound } from '../audio/sound';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { grantPatrol, progression, redeemVoucher, voucherChoices, voucherDrop } from '../game/progressionV91';
import { partCatalog } from '../game/parts';
import { newSave, type Save } from '../game/save';
import { CoreReceiptV91, PatrolRewardsV91, VoucherPickerV91 } from './PatrolRewardsV91';

vi.mock('../three/View',()=>({View:()=>null}));
vi.mock('../audio/sound',()=>({sound:{say:vi.fn(),effect:vi.fn()}}));
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const render=(view:ReactElement)=>act(()=>root.render(view));
const find=(selector:string)=>host.querySelector<HTMLButtonElement>(selector)!;
const tap=(selector:string)=>act(()=>find(selector).click());
const first=()=>grantPatrol(grantPatrol(newSave(),1),2);
function second() {
  const s=first();
  return grantPatrol(grantPatrol(redeemVoucher(s,voucherChoices(s)[0]),2),1);
}
beforeEach(()=>{
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
  host=document.createElement('div');
  document.body.append(host);
  root=createRoot(host);
});
afterEach(()=>{
  act(()=>root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
const kanaOnly=()=>{
  expect(host.textContent).not.toMatch(/\p{Script=Han}/u);
  for (const b of host.querySelectorAll('[aria-label]')) expect(b.getAttribute('aria-label')).not.toMatch(/\p{Script=Han}/u);
};

describe('パトロールのおみやげとガチャけん',()=>{
  it.each([0,1,2] as const)('tier %i: guaranteed tray, bonus only if earned, never a deduction',tier=>{
    const save=grantPatrol(newSave(),tier), onContinue=vi.fn();
    const copy=JSON.stringify(save);
    render(<PatrolRewardsV91 save={save} tier={tier} onContinue={onContinue} onVoucher={vi.fn()}/>);
    expect(host.textContent).not.toMatch(/XP|チャージ|コア|[0-9＋+]/);
    expect(host.querySelectorAll('[data-energy=chest]')).toHaveLength(1);
    expect(host.querySelectorAll('[data-energy=weapon]')).toHaveLength(1+tier);
    expect(host.querySelectorAll('[data-stamp-lit]')).toHaveLength(3);
    expect(find('[data-level-up]')).toBeTruthy();
    expect(find('[data-reward-voucher]')).toBeNull();
    expect(find('[data-hirameki-tier]')?.dataset.hiramekiTier).toBe(tier?String(tier):undefined);
    kanaOnly();
    tap('[data-reward-continue]');
    expect(onContinue).toHaveBeenCalledOnce();
    expect(JSON.stringify(save)).toEqual(copy);
  });

  it('shows accelerated issuance, lets an already-exchanged capsule be opened without a second voucher',()=>{
    const s=first(), onVoucher=vi.fn(), onContinue=vi.fn();
    render(<PatrolRewardsV91 save={s} tier={2} onContinue={onContinue} onVoucher={onVoucher} stampBonus reduced/>);
    expect(find('[data-stamp-bonus]')).toBeTruthy();
    expect(host.querySelectorAll('[data-stamp-lit=true]')).toHaveLength(3);
    expect(find('[data-show-gold=true]')).toBeTruthy();
    tap('[data-reward-voucher]');
    const choice=voucherChoices(s)[0];
    const save={...redeemVoucher(s,choice),voucherRevealV91:{serial:1,drop:voucherDrop(s,choice)!}};
    expect(progression(save).vouchers).toBe(0);
    render(<PatrolRewardsV91 save={save} tier={2} onContinue={onContinue} onVoucher={onVoucher} stampBonus reduced/>);
    expect(find('[data-reward-voucher]').textContent).toContain('あける');
    expect(find('[data-show-gold=true]')).toBeNull();
    tap('[data-reward-voucher]');
    expect(onVoucher).toHaveBeenCalledTimes(2);
    expect(onContinue).not.toHaveBeenCalled();
    kanaOnly();
  });

  it('one StrictMode voice pair, one stamp per beat, no cue on replay or after skip',async()=>{
    // The callback is the real UI clock. Unmounting cancels every queued cue.
    let frame:FrameRequestCallback|undefined;
    vi.stubGlobal('requestAnimationFrame',(callback:FrameRequestCallback)=>{frame=callback;return 1;});
    vi.stubGlobal('cancelAnimationFrame',()=>{frame=undefined;});
    vi.clearAllMocks();
    const s=first(), next=vi.fn();
    const show=async(replay=false)=>{
      render(<StrictMode><PatrolRewardsV91 save={s} tier={2} onContinue={next} onVoucher={vi.fn()}
        replay={replay} reduced={false} stampBonus/></StrictMode>);
      await act(async()=>{await Promise.resolve();});
    };
    await show();
    expect(sound.say).toHaveBeenCalledExactlyOnceWith('ひかりよ！ カイザーに とどけ！');
    const advance=(start:number,stop:number)=>act(()=>{
      for(let ms=start;ms<=stop;ms+=100){
        const draw=frame;
        frame=undefined;
        draw?.(ms);
      }
    });
    advance(0,900);
    expect(find('[data-energy=chest][data-landed=true]')).toBeTruthy();
    expect(find('[data-energy=weapon][data-landed=true]')).toBeNull();
    advance(1000,1300);
    expect(host.querySelectorAll('[data-energy=weapon][data-landed=true]')).toHaveLength(1);
    advance(1400,1900);
    expect(host.querySelectorAll('[data-energy=weapon][data-landed=true]')).toHaveLength(3);
    expect(host.querySelectorAll('[data-stamp-lit=true]')).toHaveLength(2);
    expect(find('[data-show-gold=true]')).toBeNull();
    advance(2000,3800);
    expect(find('[data-show-gold=true]')).toBeTruthy();
    expect(vi.mocked(sound.effect).mock.calls.map(([name])=>name)).toEqual([
      'coreOn','chargeUp','gachaDock','gachaDock','gachaOpen',
    ]);
    expect(sound.say).toHaveBeenCalledTimes(2);
    expect(sound.say).toHaveBeenLastCalledWith('ほしが そろったよ！ ガチャを まわそう！',true);
    await show(true);
    expect(sound.say).toHaveBeenCalledTimes(2);
    expect(frame).toBeUndefined();
    await show();
    tap('[data-reward-continue]');
    render(<div/>);
    expect(next).toHaveBeenCalledOnce();
    expect(frame).toBeUndefined();
    advance(0,3800);
    expect(sound.say).toHaveBeenCalledTimes(3);
  });

  it('distinguishes every first-ticket weapon, free previews, explicit confirmation only once',()=>{
    const s=first(), onRedeem=vi.fn(), onBack=vi.fn();
    render(<VoucherPickerV91 save={s} onRedeem={onRedeem} onBack={onBack}/>);
    const offered=Array.from(host.querySelectorAll<HTMLButtonElement>('[data-voucher-choice]'));
    expect(offered.map(b=>b.dataset.voucherChoice)).toEqual(partCatalog.filter(p=>p.category==='weapon'&&!s.owned.includes(p.key)).map(p=>p.key));
    expect(new Set(offered.map(b=>b.getAttribute('aria-label'))).size).toBe(offered.length);
    expect(find('[data-voucher-confirm]').disabled).toBe(true);
    tap('[data-voucher-choice="weapon:2"]');
    tap('[data-voucher-choice="weapon:3"]');
    expect(find('[data-voucher-choice="weapon:2"]').getAttribute('aria-pressed')).toBe('false');
    expect(find('[data-voucher-choice="weapon:3"]').getAttribute('aria-pressed')).toBe('true');
    expect(onRedeem).not.toHaveBeenCalled();
    const confirm=find('[data-voucher-confirm]');
    act(()=>{confirm.click();confirm.click();});
    expect(onRedeem).toHaveBeenCalledExactlyOnceWith({key:'weapon:3',kind:'part',serial:1});
    kanaOnly();
  });

  it('defers a later exchange without spending; preview cannot follow a changed equipped weapon',()=>{
    const s=second(), onRedeem=vi.fn(), onBack=vi.fn();
    const show=(save:Save)=>render(<VoucherPickerV91 save={save} onRedeem={onRedeem} onBack={onBack}/>);
    show(s);
    expect(find('[data-choice-kind=part]').textContent).toContain('あたらしい');
    tap('[data-choice-kind=cores]');
    tap('[data-voucher-back]');
    expect(onBack).toHaveBeenCalledOnce();
    expect(onRedeem).not.toHaveBeenCalled();
    show({...s,robot:{...s.robot,weapon:1}});
    expect(find('[data-voucher-confirm]').disabled).toBe(true);
    tap('[data-choice-kind=cores]');
    tap('[data-voucher-confirm]');
    expect(onRedeem).toHaveBeenCalledExactlyOnceWith({key:'weapon:1',kind:'cores',serial:2});
    kanaOnly();
  });

  it('still offers two universal cores with a max equipped weapon and missing parts',()=>{
    const s=second();
    const save={...s,progressionV91:{...progression(s),weaponLevels:{'weapon:0':4 as const}}};
    render(<VoucherPickerV91 save={save} onBack={vi.fn()} onRedeem={vi.fn()}/>);
    expect(find('[data-choice-kind=part]')).toBeTruthy();
    expect(find('[data-choice-kind=cores]').querySelectorAll('.pr91-core')).toHaveLength(2);
    const done=redeemVoucher(save,voucherChoices(save).find(c=>c.kind==='cores')!);
    render(<CoreReceiptV91 save={done} onContinue={vi.fn()}/>);
    expect(host.textContent).toContain('どの ぶきにも');
    expect(host.textContent).not.toContain('バッジ');
    kanaOnly();
  });

  it('displays +2, or a badge instead of falsely promising upgrades to a fully tuned collection',()=>{
    const s=second(), onContinue=vi.fn();
    render(<CoreReceiptV91 save={s} onContinue={onContinue}/>);
    expect(host.querySelectorAll('.pr91-core')).toHaveLength(2);
    expect(host.textContent).not.toMatch(/[0-9＋+]/);
    expect(host.textContent).toContain('サーベル');
    tap('[data-core-continue]');
    expect(onContinue).toHaveBeenCalledOnce();
    const max:Save={...s,owned:partCatalog.map(p=>p.key),progressionV91:{
      ...progression(s),weaponLevels:Object.fromEntries(partCatalog.filter(p=>p.category==='weapon').map(p=>[p.key,4 as const])),
    }};
    render(<VoucherPickerV91 save={max} onBack={vi.fn()} onRedeem={vi.fn()}/>);
    expect(host.textContent).toContain('バッジ');
    const done=redeemVoucher(max,voucherChoices(max)[0]);
    render(<CoreReceiptV91 save={done} onContinue={onContinue}/>);
    expect(host.textContent).toContain('キラキラ バッジ');
    expect(host.textContent).not.toContain('コア');
    kanaOnly();
  });
});
