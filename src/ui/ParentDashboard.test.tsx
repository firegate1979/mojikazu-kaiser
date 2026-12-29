// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newPilotSave, type PilotId } from '../game/pilotProfiles';
import { recordParentAnalyticsObservation } from '../game/parentAnalyticsV1';
import { cancelFocus, reserveFocus } from '../game/parentFocusV101';
import type { Save } from '../game/save';
import { dayKey } from '../game/save';
import { Parent } from './Parent';

function sample() {
  let save=newPilotSave('ao');
  for(let n=0;n<5;n++){
    save=recordParentAnalyticsObservation(save,'ao',{
      day:dayKey(),source:'practice',kind:'compose',mode:'compose',level:2,
      lane:'auto',guide:0,outcome:n===4?'recoveredTransfer':'independent',
      fact:'different-'+n,session:'one',
    });
  }
  return {...save,parentPilotLabel:'親用の別名'};
}

describe('おうちのひと・見守り',()=>{
  let host:HTMLDivElement;
  let root:ReturnType<typeof createRoot>;
  let slots:Record<PilotId,Save>;
  const read=vi.fn((id:PilotId)=>slots[id]);
  const update=vi.fn();
  const lock=vi.fn();
  const get=(selector:string)=>host.querySelector<HTMLElement>(selector)!;
  const click=(selector:string)=>act(()=>get(selector).click());
  function TestParent() {
    const [active,onSelect]=useState<PilotId>('ao');
    const [,refresh]=useState(0);
    return <Parent save={slots[active]} update={update} pilot={{
      active,onSelect,peek:read,onReset:()=>false,onLock:lock,
      onFocus:(owner,kind,level)=>{
        slots[owner]=reserveFocus(slots[owner],owner,kind,level);
        refresh(x=>x+1);
        return true;
      },
      onCancelFocus:owner=>{
        slots[owner]=cancelFocus(slots[owner],owner);
        refresh(x=>x+1);
        return true;
      },
    }}/>;
  }
  function unlock() {
    const [a,b]=get('.gate label').textContent!.match(/\d+/g)!.map(Number);
    const input=get('#gate-answer');
    act(()=>{
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(input,String(a*b));
      input.dispatchEvent(new Event('input',{bubbles:true}));
    });
    act(()=>get('.gate').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));
  }
  beforeEach(()=>{
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
    vi.useFakeTimers();
    slots={ao:sample(),riku:newPilotSave('riku')};
    host=document.createElement('div');
    document.body.append(host);
    root=createRoot(host);
    act(()=>root.render(<TestParent/>));
  });
  afterEach(()=>{
    act(()=>root.unmount());
    host.remove();
    vi.clearAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('ゲート内だけで読み、並列の文章には数値や編集を出さない。長時間離れると再確認',()=>{
    expect(read).not.toHaveBeenCalled();
    expect(host.textContent).not.toContain('親用の別名');
    unlock();
    expect(read).toHaveBeenCalledWith('riku');
    expect(get('[data-parent-together]').textContent).toContain('親用の別名');
    expect(host.querySelectorAll('.pd-today')).toHaveLength(2);
    expect(get('[data-parent-together]').textContent).not.toMatch(/%|順位|合格/);
    expect(get('[data-parent-sound]')).toBeNull();
    expect(get('[data-parent-reset-open]')).toBeNull();
    expect(document.activeElement).toBe(get('h1'));
    act(()=>{
      window.dispatchEvent(new Event('pagehide'));
      vi.advanceTimersByTime(119999);
      window.dispatchEvent(new Event('pageshow'));
    });
    expect(lock).not.toHaveBeenCalled();
    act(()=>{
      window.dispatchEvent(new Event('pagehide'));
      vi.advanceTimersByTime(120000);
      window.dispatchEvent(new Event('pageshow'));
    });
    expect(lock).toHaveBeenCalledTimes(1);
    expect(get('#gate-answer')).toBeTruthy();
    expect(host.textContent).not.toContain('親用の別名');
    expect(update).not.toHaveBeenCalled();
  });

  it('欠測軸に線を引かず、提示Lvと手がかりの内訳を読める。固定を自動に混ぜない',()=>{
    unlock();
    click('[data-pilot-choice=ao]');
    click('[data-parent-tab=learn]');
    const count=(selector:string)=>host.querySelectorAll(selector).length;
    expect(count('[data-observation-point]')).toBe(1);
    expect(count('[data-observation-link]')).toBe(0);
    expect(count('[data-parent-cell]')).toBe(112);
    const cell='[data-parent-cell=compose][data-level="2"]';
    expect(get(cell).getAttribute('aria-label')).toContain('自力初回 4問、別題 1問');
    expect(get(cell).dataset.status).not.toBe('stable'); // a single day
    click('[data-parent-expand]');
    click(cell);
    expect(get('[data-parent-detail]').textContent).toContain('自力初回4問');
    click('[data-parent-close-detail]');
    click('[data-parent-lane=fixed]');
    expect(count('[data-observation-point]')).toBe(0);
    expect(get(cell).dataset.status).toBe('unseen');
    click('[data-parent-lane=auto]');
    expect(get(cell).dataset.status).toBe('transfer');
    expect(update).not.toHaveBeenCalled();
  });

  it('未確定の予約を引き継がず、確定後も同じ一人の予約だけを取り消せる',()=>{
    unlock();
    click('[data-pilot-choice=riku]');
    click('[data-parent-tab=learn]');
    click('[data-parent-expand]');
    click('[data-parent-cell=compose][data-level="3"]');
    click('[data-parent-reserve=compose]');
    expect(get('[data-parent-reserve-for=riku]').textContent).toContain('重点練習 Lv3');
    expect(slots.riku.parentFocusV101).toBeUndefined();
    click('[data-parent-reserve-confirm]');
    expect(slots.riku.parentFocusV101).toMatchObject({owner:'riku',kind:'compose',level:3});
    click('[data-pilot-choice=ao]');
    expect(get('[data-parent-reserved]')).toBeNull();
    click('[data-pilot-choice=riku]');
    click('[data-parent-reserve-cancel]');
    expect(slots.riku.parentFocusV101).toBeUndefined();
    expect(slots.ao.parentFocusV101).toBeUndefined();
    expect(update).not.toHaveBeenCalled();
  });
});
