// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newSave, updateName, type Save } from '../game/save';
import { cognitiveGames, recordCognitive, progressFor, type CognitiveProgress, type CognitiveKind } from '../learning/cognitive';
import { Parent } from './Parent';
import { pilotInfo, type PilotId } from '../game/pilotProfiles';

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const get = <T extends HTMLElement = HTMLElement>(selector: string) => host.querySelector<T>(selector)!;
const card = (kind: 'compose' | 'mora') => get(`[data-proficiency-kind="${kind}"]`);
const metrics = (kind: 'compose' | 'mora') =>
  Array.from(card(kind).querySelectorAll('dd'), e => e.textContent);
function fill(selector: string, answer: string) {
  const input = get<HTMLInputElement>(selector);
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, answer);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
function openParent() {
  const [a, b] = get('.gate label').textContent!.match(/\d+/g)!.map(Number);
  const fullWidth = String(a * b).replace(/\d/g, digit => String.fromCharCode(0xff10 + Number(digit)));
  fill('#gate-answer', fullWidth);
  act(() => get<HTMLFormElement>('.gate').requestSubmit());
}
function Screen({ initial }: { initial: Save }) {
  const [save, setSave] = useState(initial);
  return <Parent save={save} update={setSave}/>;
}
const mount = (initial = newSave()) => act(() => root.render(<Screen initial={initial}/>));

describe('おうちのひとのテーマ別練習', () => {
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  it('保護者ゲートの先に2テーマ。未計測は0点と表示しない', () => {
    mount();
    expect(get('[data-proficiency]')).toBeNull();
    fill('#gate-answer', '0');
    act(() => get<HTMLFormElement>('.gate').requestSubmit());
    expect(get('[role="status"]').textContent).toContain('もう一度');
    expect(get('[data-proficiency]')).toBeNull();
    openParent();
    expect(host.querySelectorAll('[data-proficiency-kind]')).toHaveLength(2);
    expect(card('compose').textContent).toContain('かずの くみあわせ');
    expect(card('mora').textContent).toContain('えきめい・しりとり');
    expect(card('compose').textContent).toContain('未体験');
    expect(card('mora').textContent).toContain('未体験');
    for (const kind of ['compose','mora'] as const) {
      expect(card(kind).dataset.proficiencyState).toBe('unseen');
      expect(card(kind).textContent).toContain('Lv1');
      expect(metrics(kind)).toEqual(['なし', '判定なし']);
      expect(card(kind).textContent).not.toMatch(/0%|0\s*\/\s*0/);
    }
    expect(get('.proficiency-note').textContent).toContain('音声が聞けないときの練習を集計しません');
  });

  it('合格・練習・昇級直後を区別し、別レベルの答えを現在Lvに混ぜない', () => {
    let progress: CognitiveProgress = {};
    const trial = (kind: CognitiveKind, first: boolean, assisted = false) => {
      const { level, seen } = progressFor(progress, kind);
      const question = cognitiveGames[kind].create(level, () => (seen * .271) % 1);
      progress = recordCognitive(progress, question, { first, eligible:true }, assisted);
    };
    for (let lv = 1; lv <= 4; lv++) {
      for (let n = 0; n < 5; n++) trial('compose', n !== 0);
    }
    for (let n = 0; n < 5; n++) trial('mora', true, n === 0);
    mount({ ...newSave(), cognitiveProgress: progress });
    openParent();
    expect(card('compose').dataset.proficiencyState).toBe('mastered');
    expect(card('compose').textContent).toContain('Lv4');
    expect(card('compose').textContent).toContain('ひとりでできた！');
    expect(metrics('compose')).toEqual(['20回', '4 / 5問']);
    expect(card('mora').dataset.proficiencyState).toBe('practicing');
    expect(card('mora').textContent).toContain('Lv2');
    expect(card('mora').textContent).toContain('れんしゅう中');
    expect(metrics('mora')).toEqual(['5回', '判定なし']);
  });

  it('音声なしの体験と有効な挑戦を区別する', () => {
    const q = cognitiveGames.mora.create(1, () => .42);
    const progress = recordCognitive({}, q, { first:true, eligible:false });
    mount({ ...newSave(), cognitiveProgress: progress });
    openParent();
    expect(card('mora').dataset.proficiencyState).toBe('practicing');
    expect(card('mora').textContent).toContain('Lv1');
    expect(card('mora').textContent).toContain('れんしゅう中');
    expect(metrics('mora')).toEqual(['なし', '判定なし']);
    expect(card('compose').dataset.proficiencyState).toBe('unseen');
  });

  it('有効な挑戦があれば、ヒントでできた回も分母に含めて初回成功ゼロと区別する', () => {
    const q = cognitiveGames.compose.create(1, () => .5);
    const progress = recordCognitive({}, q, { first:true }, true);
    mount({ ...newSave(), cognitiveProgress: progress });
    openParent();
    expect(card('compose').dataset.proficiencyState).toBe('practicing');
    expect(metrics('compose')).toEqual(['1回', '0 / 1問']);
    expect(metrics('mora')).toEqual(['なし', '判定なし']);
  });

  it('新しい2枚は既存の五角形・数値・設定の外にあり、設定に干渉しない', () => {
    mount({ ...newSave(), numbers: {1:2}, quick: {1:{seen:4,fast:3}},
      brainStats: { shape:{seen:4,first:3} } });
    openParent();
    const radar = get('.balance-radar');
    expect(radar.querySelectorAll('.radar-axis')).toHaveLength(5);
    expect(radar.querySelectorAll('.radar-value')).toHaveLength(5);
    expect(radar.getAttribute('aria-label')).toBe('5分野のバランス：かず 7%、もじ 0%、かたち・めいろ 0%、きそく 0%、スキャン・きおく 0%');
    expect(get('[data-balance]').nextElementSibling).toBe(get('[data-proficiency]'));
    expect(get('.quick-grid').textContent).toContain('1 75%');
    expect(get('.balance-bars').textContent).toContain('かたち75%3 / 4');
    expect(get('[data-puzzle-progress]')).not.toBeNull();
    const toggles = host.querySelectorAll<HTMLInputElement>('.settings .toggle-row input');
    expect(toggles).toHaveLength(5);
    expect(toggles[2].checked).toBe(true);
    act(() => toggles[2].click());
    expect(toggles[2].checked).toBe(false);
    expect(toggles[0].checked).toBe(true);
    expect(toggles[1].checked).toBe(true);
    expect(get('[data-proficiency]').textContent).toContain('テーマ別の練習');
  });
});

describe('保護者パイロット管理',()=>{
  const host=document.createElement('main');
  let root:ReturnType<typeof createRoot>;
  let state:Record<PilotId,Save>;
  let resets=vi.fn<(id:PilotId)=>void>();
  const select=<T extends HTMLElement=HTMLElement>(selector:string)=>host.querySelector<T>(selector)!;
  const click=(selector:string)=>act(()=>select<HTMLButtonElement>(selector).click());
  const switchTo=(id:PilotId)=>click('[data-pilot-choice="'+id+'"]');
  const settings=()=>select('[data-screen=settings]');
  const review=()=>select('[data-parent-reset-for]');
  const confirm=()=>select<HTMLButtonElement>('[data-parent-reset-confirm]');
  const learnName=()=>select<HTMLInputElement>('[data-parent-kana-name]');
  const localLabel=()=>select<HTMLInputElement>('[data-parent-pilot-label]');

  function input(node:HTMLInputElement,value:string,blur=false) {
    act(()=>{
      node.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(node,value);
      node.dispatchEvent(new Event('input',{bubbles:true}));
    });
    if(blur) act(()=>node.blur());
  }

  function gate() {
    const field=select<HTMLInputElement>('#gate-answer');
    const sum=select<HTMLLabelElement>('label[for=gate-answer]').textContent!.match(/\d+/g)!.map(Number);
    input(field,String(sum[0]*sum[1]));
    act(()=>select<HTMLFormElement>('form.gate').dispatchEvent(new Event('submit',{cancelable:true,bubbles:true})));
  }

  const genericPilot = (id:PilotId) => updateName(newSave(),pilotInfo[id].alias);
  function Setup({solo=false,resetSucceeds=true}:{solo?:boolean;resetSucceeds?:boolean}) {
    const [active,choose]=useState<PilotId>('ao');
    const [slots,setSlots]=useState(state);
    state=slots;
    return <Parent save={slots[active]} update={edit=>setSlots(current=>({...current,[active]:edit(current[active])}))}
      pilot={solo ? undefined : {active,onSelect:choose,onReset:id=>{
        resets(id);
        if (!resetSucceeds) return false;
        setSlots(current=>({...current,[id]:genericPilot(id)}));
        return true;
      }}}/>;
  }

  beforeEach(()=>{
    document.body.append(host);
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true);
    resets=vi.fn<(id:PilotId)=>void>();
    state={
      ao:{...genericPilot('ao'),name:'あおいろ',parentPilotLabel:'ラベルA',plays:9,numbers:{'1':2},limit:3},
      riku:{...genericPilot('riku'),name:'そらいろ',parentPilotLabel:'ラベルB',plays:15,voice:false,limit:5},
    };
    root=createRoot(host);
  });
  afterEach(()=>{
    act(()=>root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  it('従来の計算ゲートを開いた後だけ切替可能。各枠の記録と二つの名前が再バインドされる',()=>{
    act(()=>root.render(<Setup/>));
    expect(select('[data-screen=gate]')).not.toBeNull();
    expect(select('[data-pilot-switch=parent]')).toBeNull();
    expect(localLabel()).toBeNull();
    gate();
    expect(settings().dataset.parentPilot).toBe('ao');
    expect(settings().textContent).toContain('累計 9回');
    expect(select('[data-balance] svg')?.getAttribute('aria-label')).toMatch(/^5分野のバランス/);
    expect(host.querySelectorAll('[data-proficiency-kind]')).toHaveLength(2);
    expect([learnName().value,localLabel().value]).toEqual(['あおいろ','ラベルA']);

    input(learnName(),'あお',true);
    input(localLabel(),' 例のラベル ',true);
    expect(state.ao.name).toBe('あお');
    expect(state.ao.parentPilotLabel).toBe('例のラベル');

    switchTo('riku');
    expect(select('[data-screen=gate]')).toBeNull();
    expect(settings().dataset.parentPilot).toBe('riku');
    expect(settings().textContent).toContain('累計 15回');
    expect(select<HTMLSelectElement>('select').value).toBe(state.riku.focus);
    expect([...host.querySelectorAll<HTMLInputElement>('.toggle-row input')][2].checked).toBe(false);
    expect([learnName().value,localLabel().value]).toEqual(['そらいろ','ラベルB']);

    input(localLabel(),'  ',true);
    expect(state.riku.parentPilotLabel).toBeUndefined();
    expect(localLabel().value).toBe('');
    switchTo('ao');
    expect([learnName().value,localLabel().value]).toEqual(['あお','例のラベル']);
    expect(state.riku.plays).toBe(15);
  });

  it('対象を明示し、確認なしでは消さない。取り消しと切替で確認を引き継がない',()=>{
    act(()=>root.render(<Setup/>));
    gate();
    click('[data-parent-reset-open]');
    expect(review().dataset.parentResetFor).toBe('ao');
    expect(review().textContent).toContain('元に戻せません');
    expect(document.activeElement?.closest('[data-parent-reset-for]')).toBe(review());
    expect(confirm().disabled).toBe(true);
    click('[data-parent-reset-confirm]');
    expect(resets).not.toHaveBeenCalled();
    click('[data-parent-reset-for] input[type=checkbox]');
    expect(confirm().disabled).toBe(false);
    act(()=>review().dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true})));
    expect(review()).toBeNull();
    expect(document.activeElement).toBe(select('[data-parent-reset-open]'));
    expect(state.ao.plays).toBe(9);

    click('[data-parent-reset-open]');
    click('[data-parent-reset-for] input[type=checkbox]');
    switchTo('riku');
    expect(review()).toBeNull();
    click('[data-parent-reset-open]');
    expect(review().dataset.parentResetFor).toBe('riku');
    expect(confirm().disabled).toBe(true);
    click('[data-parent-reset-cancel]');
    expect(resets).not.toHaveBeenCalled();
    expect([state.ao.plays,state.riku.plays]).toEqual([9,15]);
  });

  it('二段階を経たパイロットだけ初期化、他の枠は同一。ゲートは開いたまま',()=>{
    act(()=>root.render(<Setup/>));
    gate();
    const riku=state.riku;
    click('[data-parent-reset-open]');
    click('[data-parent-reset-for] input[type=checkbox]');
    act(()=>{
      const action=confirm();
      action.click();
      action.click();
    });
    expect(resets).toHaveBeenCalledExactlyOnceWith('ao');
    expect(state.ao.plays).toBe(0);
    expect(learnName().value).toBe(pilotInfo.ao.alias);
    expect(localLabel().value).toBe('');
    expect(state.riku).toBe(riku);
    expect(settings().dataset.parentPilot).toBe('ao');
    expect(settings().querySelector('[role=status]')?.textContent).toContain('初期化しました');
    switchTo('riku');
    expect([learnName().value,localLabel().value]).toEqual(['そらいろ','ラベルB']);
  });

  it('保存失敗を成功と表示せず、チェックを外して明示的な再確認を求める',()=>{
    act(()=>root.render(<Setup resetSucceeds={false}/>));
    gate();
    click('[data-parent-reset-open]');
    click('[data-parent-reset-for] input[type=checkbox]');
    click('[data-parent-reset-confirm]');
    expect(resets).toHaveBeenCalledExactlyOnceWith('ao');
    expect(confirm().disabled).toBe(true);
    expect(review().querySelector('[role=alert]')?.textContent).toContain('初期化できませんでした');
    expect(settings().querySelector('[role=status]')).toBeNull();
    expect([state.ao.plays,state.riku.plays]).toEqual([9,15]);
  });

  it('パイロット連携のない従来呼び出しでも既存ゲート・設定・レーダーを維持',()=>{
    act(()=>root.render(<Setup solo/>));
    gate();
    expect(settings()).not.toBeNull();
    expect(select('[data-balance]')).not.toBeNull();
    expect(select('[data-parent-pilot-panel]')).toBeNull();
    expect(learnName().value).toBe('あおいろ');
  });
});
