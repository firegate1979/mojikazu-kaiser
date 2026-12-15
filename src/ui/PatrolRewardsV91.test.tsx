// @vitest-environment jsdom
import { act, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { grantPatrol, progression, redeemVoucher, voucherChoices, voucherDrop } from '../game/progressionV91';
import { partCatalog } from '../game/parts';
import { newSave, type Save } from '../game/save';
import { CoreReceiptV91, PatrolRewardsV91, VoucherPickerV91 } from './PatrolRewardsV91';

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
    const basic=find('[data-patrol-base]').textContent;
    expect(basic).toMatch(/\+4.*XP.*\+1.*コア.*\+1.*スタンプ/);
    expect(find('[data-reward-voucher]')).toBeNull();
    if(!tier) expect(find('[data-hirameki-tier]')).toBeNull();
    else {
      const extra=find('[data-hirameki-tier]').textContent;
      expect(extra).toContain('コア +'+tier);
      expect(extra).toContain('チャージ +'+tier);
      expect(extra?.includes('じゃくてん')).toBe(tier===2);
    }
    kanaOnly();
    tap('[data-reward-continue]');
    expect(onContinue).toHaveBeenCalledOnce();
    expect(JSON.stringify(save)).toEqual(copy);
  });

  it('shows accelerated issuance, lets an already-exchanged capsule be opened without a second voucher',()=>{
    const s=first(), onVoucher=vi.fn(), onContinue=vi.fn();
    render(<PatrolRewardsV91 save={s} tier={2} onContinue={onContinue} onVoucher={onVoucher} stampBonus/>);
    expect(find('[data-stamp-bonus]').textContent).toContain('+1');
    tap('[data-reward-voucher]');
    const choice=voucherChoices(s)[0];
    const save={...redeemVoucher(s,choice),voucherRevealV91:{serial:1,drop:voucherDrop(s,choice)!}};
    expect(progression(save).vouchers).toBe(0);
    render(<PatrolRewardsV91 save={save} tier={2} onContinue={onContinue} onVoucher={onVoucher} stampBonus/>);
    expect(find('[data-reward-voucher]').textContent).toContain('あける');
    expect(host.textContent).not.toContain('ガチャけん +1');
    tap('[data-reward-voucher]');
    expect(onVoucher).toHaveBeenCalledTimes(2);
    expect(onContinue).not.toHaveBeenCalled();
    kanaOnly();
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
    expect(find('[data-choice-kind=cores]').textContent).toContain('せいびコア +2');
    const done=redeemVoucher(save,voucherChoices(save).find(c=>c.kind==='cores')!);
    render(<CoreReceiptV91 save={done} onContinue={vi.fn()}/>);
    expect(host.textContent).toContain('どの ぶきにも');
    expect(host.textContent).not.toContain('バッジ');
    kanaOnly();
  });

  it('displays +2, or a badge instead of falsely promising upgrades to a fully tuned collection',()=>{
    const s=second(), onContinue=vi.fn();
    render(<CoreReceiptV91 save={s} onContinue={onContinue}/>);
    expect(host.textContent).toContain('コア +2');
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
    expect(host.textContent).toContain('キラキラ バッジ ×1');
    expect(host.textContent).not.toContain('コア');
    kanaOnly();
  });
});
