// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newSave, updateName, type Save } from '../game/save';
import { cognitiveGames, recordCognitive, progressFor, type CognitiveProgress, type CognitiveKind } from '../learning/cognitive';
import { Parent } from './Parent';
import { pilotInfo, type PilotId } from '../game/pilotProfiles';
import type { Tier2Kind, Tier2Mode } from '../game/tier2Practice';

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
    expect(select<HTMLSelectElement>('[data-parent-focus]').value).toBe(state.riku.focus);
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

  function change(selector:string,value:string) {
    const node=select<HTMLSelectElement>(selector);
    act(()=>{
      node.value=value;
      node.dispatchEvent(new Event('change',{bubbles:true}));
    });
  }
  const theme=(key:string)=>select<HTMLSelectElement>(`[data-progress-theme="${key}"]`);
  const setTheme=(key:string,value:string)=>change(`[data-progress-theme="${key}"]`,value);
  const route=(key:'line'|'stop')=>select<HTMLSelectElement>(`[data-progress-route-${key}]`);
  const routeAction=(key:string)=>click(`[data-progress-route-action="${key}"]`);
  const withoutSettings=(save:Save)=>{
    const {progressSettings,...earned}=save;
    return earned;
  };

  it('ゲート内の3つの全体プリセットと20テーマ。個別の自動はプリセットを上書き',()=>{
    act(()=>root.render(<Setup/>));
    expect(select('[data-parent-progress]')).toBeNull();
    gate();
    expect(host.querySelectorAll('[data-progress-preset]')).toHaveLength(3);
    expect(select('[data-progress-preset=auto]')?.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelectorAll('[data-progress-theme]')).toHaveLength(20);
    expect([...theme('bridge').options].map(o=>o.value)).toEqual(['auto','1','2','3','4']);
    expect(theme('bridge').closest('label')?.textContent).toContain('はしを なおそう');
    expect(theme('camera').closest('label')?.textContent).toContain('えきの カメラ');
    for(const [key,label] of [['turntable','3D くるりん てんしゃだい！'],['cargo','3D かくれた にもつ ぶろっく！'],
      ['share','わけっこ しゃこ'],['gridMap','しれい マップえき'],['story','おはなし はいたつえき'],
      ['balance','シーソー けいりょうじょ'],['fold','かさね・かがみ・おりがみ']]) {
      expect(theme(key).closest('label')?.textContent).toContain(label);
      expect([...theme(key).options].map(o=>o.value)).toEqual(['auto','1','2','3','4']);
    }

    click('[data-progress-preset=first]');
    expect(theme('numbers').value).toBe('1');
    expect(theme('dots').value).toBe('1');
    setTheme('maze','4');
    setTheme('mora','auto');
    expect(state.ao.progressSettings).toMatchObject({preset:'first',perTheme:{maze:4,mora:'auto'}});
    expect(theme('maze').value).toBe('4');
    expect(theme('mora').value).toBe('auto');
    expect(theme('camera').value).toBe('1');
    expect(theme('turntable').value).toBe('1');
    expect(theme('cargo').value).toBe('1');
    expect(theme('share').value).toBe('1');
    expect(theme('gridMap').value).toBe('1');
    expect(theme('story').value).toBe('1');
    expect(theme('balance').value).toBe('1');
    expect(theme('fold').value).toBe('1');
    setTheme('turntable','4');
    setTheme('cargo','auto');
    expect(theme('turntable').value).toBe('4');
    expect(theme('cargo').value).toBe('auto');
    expect(state.riku.progressSettings).toBeUndefined();

    click('[data-progress-preset=challenge]');
    expect(state.ao.progressSettings).toMatchObject({preset:'challenge',perTheme:{}});
    expect(theme('numbers').value).toBe('3');
    expect(theme('maze').value).toBe('2');
    expect(theme('turntable').value).toBe('2');
    expect(theme('cargo').value).toBe('2');
    expect(theme('share').value).toBe('2');
    expect(theme('gridMap').value).toBe('2');
    expect(theme('story').value).toBe('2');
    expect(theme('balance').value).toBe('2');
    expect(theme('fold').value).toBe('2');
    click('[data-progress-preset=auto]');
    expect(theme('numbers').value).toBe('auto');
    expect(theme('maze').value).toBe('auto');
  });

  it('新しい2テーマの確定記録だけを閲覧中のパイロットごとに表示。出題指定で実績を変更しない',()=>{
    state.ao={...state.ao,spatialScores:{
      turntable:{level:2,seen:7,first:5,recent:[false,true]},
      cargo:{level:1,seen:0,first:0,recent:[]},
    }};
    state.riku={...state.riku,spatialScores:{
      cargo:{level:1,seen:2,first:0,recent:[false,false]},
    },spatialExercises:{
      turntable:{level:4,seed:42,serial:1,avoid:[],pending:{first:true}},
    }};
    const before=state.ao, sibling=state.riku;
    const stats=(key:string)=>select(`[data-spatial-score="${key}"]`);
    act(()=>root.render(<Setup/>));
    expect(select('[data-spatial-scores]')).toBeNull();
    gate();
    expect(stats('turntable').textContent).toContain('自動 Lv2');
    expect([...stats('turntable').querySelectorAll('dd')].map(e=>e.textContent)).toEqual(['7問','5 / 7問']);
    expect(stats('cargo')).toBeNull();
    setTheme('turntable','4');
    expect(theme('turntable').value).toBe('4');
    expect(stats('turntable').textContent).toContain('自動 Lv2');
    expect(state.ao.spatialScores).toBe(before.spatialScores);
    expect(state.riku).toBe(sibling);

    switchTo('riku');
    expect(stats('turntable')).toBeNull();
    expect([...stats('cargo').querySelectorAll('dd')].map(e=>e.textContent)).toEqual(['2問','0 / 2問']);
    expect(theme('turntable').value).toBe('auto');
    setTheme('cargo','3');
    expect(state.riku.spatialScores).toBe(sibling.spatialScores);
    expect(state.riku.spatialExercises).toBe(sibling.spatialExercises);
    switchTo('ao');
    expect(theme('turntable').value).toBe('4');
    expect(stats('cargo')).toBeNull();
  });

  const observation=()=>select('[data-share-observations]');
  const observationStatuses=()=>Array.from(observation().querySelectorAll<HTMLElement>('[data-share-observation-level]'),
    node=>[node.dataset.shareObservationLevel,node.dataset.shareObservationStatus,node.querySelector('.proficiency-status')?.textContent]);
  const tip=()=>select('[data-share-home-tip]');
  const shareRecord=(independent:number,supported:number,recent:boolean[])=>({independent,supported,completed:independent+supported,recent});
  const mapObservation=()=>select('[data-grid-map-observations]');
  const mapStatuses=()=>Array.from(mapObservation().querySelectorAll<HTMLElement>('[data-grid-map-observation-level]'),
    node=>[node.dataset.gridMapObservationLevel,node.dataset.gridMapObservationStatus,node.querySelector('.proficiency-status')?.textContent]);
  const mapTip=()=>select('[data-grid-map-home-tip]');
  const storyObservation=()=>select('[data-story-observations]');
  const storyTip=()=>select('[data-story-home-tip]');
  const storyRows=()=>Array.from(storyObservation().querySelectorAll<HTMLElement>('[data-story-observation-level]'),
    node=>[node.dataset.storyObservationLevel,node.dataset.storyObservationStatus,
      ...['independent','supported','visual'].map(key=>node.querySelector('[data-story-count="'+key+'"]')?.textContent)]);
  const storyRecord=(independent:number,supported:number,visual:number)=>({
    independent,supported,visual,completed:independent+supported+visual,recent:[],
  });

  const reasoningCard=(kind:Tier2Kind)=>select(`[data-${kind}-observations]`);
  const reasoningRows=(kind:Tier2Kind)=>Array.from(reasoningCard(kind).querySelectorAll('article'),node=>[
    node.getAttribute(`data-${kind}-observation-level`),node.getAttribute(`data-${kind}-observation-mode`),
    node.getAttribute(`data-${kind}-observation-status`),...Array.from(node.querySelectorAll('dd'),dd=>dd.textContent),
  ]);
  const reasoningRecord=(mode:Tier2Mode,independent:number,supported:number)=>({
    ...shareRecord(independent,supported,[]),byMode:{[mode]:{independent,supported}},
  });
  const reasoningKinds=['balance','fold'] as const;

  it('つり合いと図形はゲート内だけ。出題指定・モード不明・未完了の記録を正答とみなさない',()=>{
    state.ao={...state.ao,progressSettings:{preset:'challenge',perTheme:{fold:4,balance:3}},
      balanceProgress:{1:shareRecord(2,0,[true,true]),2:{...reasoningRecord('unit',1,0),completed:0}},
      foldProgress:{1:reasoningRecord('mirror',1,0)}};
    const before=state.ao;
    act(()=>root.render(<Setup/>));
    for(const kind of reasoningKinds) expect(reasoningCard(kind)).toBeNull();
    gate();
    for(const kind of reasoningKinds) {
      const card=reasoningCard(kind);
      expect(card.querySelectorAll('.proficiency-status')).toHaveLength(4);
      expect(card.querySelectorAll('dd')).toHaveLength(0);
      expect(card.querySelector(`[data-${kind}-home-tip="1"]`)).not.toBeNull();
      expect(card.textContent).toContain('未観察');
      expect(card.textContent).not.toMatch(/あおいろ|そらいろ|ラベル[AB]|ランキング|順位|平均|%|％|0点/);
    }
    expect(reasoningCard('balance').textContent).toContain('スポンジ');
    expect(reasoningCard('fold').textContent).toContain('透ける紙');
    expect(state.ao).toBe(before);
  });

  it('各段階の実際の推理・重ね・鏡・折りの記録と家庭のヒントを分離し、両テーマの手動Lvは閲覧中の枠にだけ反映',()=>{
    state.ao={...state.ao,progressSettings:{preset:'first',route:25,perTheme:{story:4}},
      balanceProgress:{1:reasoningRecord('tilt',2,1),3:reasoningRecord('transitive',0,2)},
      foldProgress:{1:reasoningRecord('overlap',2,0),2:reasoningRecord('mirror',0,1),3:reasoningRecord('unfold',1,1)}};
    state.riku={...state.riku,balanceProgress:{2:reasoningRecord('unit',1,0),4:reasoningRecord('equal',1,2)},
      foldProgress:{4:reasoningRecord('unfold',0,3)}};
    const a=state.ao,b=state.riku;
    act(()=>root.render(<Setup/>));
    gate();
    const balanceA=[['1','tilt','independent','2問','1問'],['2','unit','unobserved'],
      ['3','transitive','supported','0問','2問'],['4','equal','unobserved']];
    const foldA=[['1','overlap','independent','2問','0問'],['2','mirror','supported','0問','1問'],
      ['3','unfold','independent','1問','1問'],['4','unfold','unobserved']];
    expect(reasoningRows('balance')).toEqual(balanceA);
    expect(reasoningRows('fold')).toEqual(foldA);
    expect(select('[data-balance-home-tip="3"] > p').textContent).toContain('赤と黄');
    expect(select('[data-fold-home-tip="2"] > p').textContent).toContain('縦線');
    click('[data-fold-home-tip] summary');
    expect(select<HTMLDetailsElement>('[data-fold-home-tip] details').open).toBe(true);
    for(const kind of reasoningKinds) {
      for(const level of ['1','2','3','4','auto']){
        setTheme(kind,level);
        expect(theme(kind).value).toBe(level);
        expect(state.ao.progressSettings?.perTheme?.[kind]).toBe(level==='auto' ? level : Number(level));
      }
    }
    setTheme('balance','4');
    expect(state.ao.progressSettings).toEqual({preset:'first',route:25,perTheme:{story:4,balance:4,fold:'auto'}});
    expect(withoutSettings(state.ao)).toEqual(withoutSettings(a));
    expect(state.riku).toBe(b);
    const changed=state.ao;

    switchTo('riku');
    expect(select<HTMLDetailsElement>('[data-fold-home-tip] details').open).toBe(false);
    expect(reasoningRows('balance')).toEqual([['1','tilt','unobserved'],['2','unit','independent','1問','0問'],
      ['3','transitive','unobserved'],['4','equal','independent','1問','2問']]);
    expect(reasoningRows('fold')).toEqual([['1','overlap','unobserved'],['2','mirror','unobserved'],
      ['3','unfold','unobserved'],['4','unfold','supported','0問','3問']]);
    expect(select('[data-fold-home-tip="4"] > p').textContent).toContain('穴を2つ');
    expect(theme('balance').value).toBe('auto');
    setTheme('balance','2');
    setTheme('fold','3');
    expect(state.riku.progressSettings?.perTheme).toEqual({balance:2,fold:3});
    expect(withoutSettings(state.riku)).toEqual(withoutSettings(b));
    expect(state.ao).toBe(changed);
    switchTo('ao');
    expect(theme('balance').value).toBe('4');
    expect(theme('fold').value).toBe('auto');
    expect(reasoningRows('balance')).toEqual(balanceA);
    expect(reasoningRows('fold')).toEqual(foldA);
  });

  it('聞き取りはゲート内だけ。旧保存では他の練習実績や出題指定から推定せず未観察にする',()=>{
    state.ao={...state.ao,gridMapProgress:{1:shareRecord(1,0,[true])},progressSettings:{preset:'challenge',perTheme:{story:4}}};
    const before=state.ao;
    act(()=>root.render(<Setup/>));
    expect(storyObservation()).toBeNull();
    expect(storyTip()).toBeNull();
    gate();
    expect(theme('story').value).toBe('4');
    const card=storyObservation();
    for(const label of ['聞き取り・おはなし','ひとつの指示','ふたつの条件','順序','お話の記憶','聞き取りの記録に含めません'])
      expect(card.textContent).toContain(label);
    expect(card.querySelectorAll('.proficiency-status')).toHaveLength(4);
    expect(storyRows()).toEqual(['1','2','3','4'].map(l=>[l,'unobserved','0問','0問','0問']));
    expect(storyTip().dataset.storyHomeTip).toBe('1');
    expect(storyTip().textContent).toContain('タオルを持ってきて');
    expect(mapStatuses()[0][1]).toBe('independent');
    expect(state.ao).toBe(before);
  });

  it('聞き取りの初回・再生や再挑戦・絵の記録と家庭の提案は、出題設定とは別に閲覧中の枠だけを表示',()=>{
    state.ao={...state.ao,storyProgress:{1:storyRecord(2,3,4),2:storyRecord(0,0,2),3:storyRecord(0,1,1)},
      progressSettings:{preset:'first',route:13,perTheme:{gridMap:4}}};
    state.riku={...state.riku,storyProgress:{3:storyRecord(0,0,0),4:storyRecord(0,1,0)}};
    const a=state.ao,b=state.riku;
    act(()=>root.render(<Setup/>));
    gate();
    const first=[['1','independent','2問','3問','4問'],['2','visual','0問','0問','2問'],
      ['3','supported','0問','1問','1問'],['4','unobserved','0問','0問','0問']];
    expect(storyRows()).toEqual(first);
    expect(storyTip().dataset.storyHomeTip).toBe('2');
    expect(storyTip().textContent).toContain('椅子の駅');
    expect(storyObservation().textContent).not.toMatch(/あおいろ|そらいろ|ラベル[AB]|ランキング|順位|平均|%|％/);
    for(const x of ['1','2','3','4','auto']){
      setTheme('story',x);
      expect(theme('story').value).toBe(x);
      expect(theme('gridMap').value).toBe('4');
      expect(state.ao.progressSettings?.perTheme?.story).toBe(x==='auto' ? x : Number(x));
      expect(state.ao.progressSettings?.route).toBe(13);
      expect(state.ao.storyProgress).toBe(a.storyProgress);
      expect(storyRows()).toEqual(first);
      expect(state.riku).toBe(b);
    }
    const updated=state.ao;
    switchTo('riku');
    expect(storyRows()).toEqual([...['1','2','3'].map(l=>[l,'unobserved','0問','0問','0問']),
      ['4','supported','0問','1問','0問']]);
    expect(storyTip().dataset.storyHomeTip).toBe('4');
    expect(storyTip().textContent).toContain('何を持っていた？');
    setTheme('story','3');
    expect(state.riku.progressSettings?.perTheme?.story).toBe(3);
    expect(state.riku.storyProgress).toBe(b.storyProgress);
    expect(state.ao).toBe(updated);
    switchTo('ao');
    expect(theme('story').value).toBe('auto');
    expect(storyRows()).toEqual(first);
    expect(storyTip().dataset.storyHomeTip).toBe('2');
  });

  it('聞き取りを各段階で一度で答えたら配達ごっこの役割交代をひとつ提案する',()=>{
    const done=storyRecord(1,0,0);
    state.ao={...state.ao,storyProgress:{1:done,2:done,3:done,4:done}};
    act(()=>root.render(<Setup/>));
    gate();
    expect(storyObservation().querySelectorAll('[data-story-home-tip]')).toHaveLength(1);
    expect(storyTip().dataset.storyHomeTip).toBe('review');
    expect(storyTip().textContent).toContain('お子さんが駅長さん');
    expect(mapTip().dataset.gridMapHomeTip).toBe('1');
    expect(tip().dataset.shareHomeTip).toBe('1');
  });

  it('位置と移動はゲート内だけ。旧保存のわけっこの記録や出題指定は未観察のままにする',()=>{
    state.ao={...state.ao,shareProgress:{1:shareRecord(1,0,[true])},progressSettings:{preset:'challenge',perTheme:{gridMap:4}}};
    const before=state.ao;
    act(()=>root.render(<Setup/>));
    expect(mapObservation()).toBeNull();
    expect(mapTip()).toBeNull();
    gate();
    expect(theme('gridMap').value).toBe('4');
    expect(mapObservation().textContent).toContain('位置と移動（しれいマップえき）');
    for(const name of ['順番と隣','段と列','2手の移動','3手の移動'])expect(mapObservation().textContent).toContain(name);
    expect(mapStatuses()).toEqual(['1','2','3','4'].map(l=>[l,'unobserved','未観察']));
    expect(observationStatuses()[0]).toEqual(['1','independent','ひとりでできた']);
    expect(mapObservation().querySelector('[data-share-observation-level]')).toBeNull();
    expect(observation().querySelector('[data-grid-map-observation-level]')).toBeNull();
    expect(mapTip().dataset.gridMapHomeTip).toBe('1');
    expect(mapTip().textContent).toContain('2×3マス');
    expect(mapTip().textContent).toContain('星の隣');
    expect(state.ao).toBe(before);
  });

  it('位置と移動の設定、完了した段階、実物遊びの提案を閲覧中のパイロットごとに切り替える',()=>{
    state.ao={...state.ao,gridMapProgress:{1:shareRecord(1,1,[true,false]),2:shareRecord(0,0,[]),3:shareRecord(0,1,[false])},
      progressSettings:{preset:'first',route:13,perTheme:{share:4}}};
    state.riku={...state.riku,gridMapProgress:{2:shareRecord(1,0,[true]),4:shareRecord(0,1,[false])}};
    const a=state.ao,b=state.riku;
    act(()=>root.render(<Setup/>));
    gate();
    const first=[['1','independent','ひとりでできた'],['2','unobserved','未観察'],
      ['3','supported','手がかりでできた'],['4','unobserved','未観察']];
    expect(mapStatuses()).toEqual(first);
    expect(mapTip().dataset.gridMapHomeTip).toBe('3');
    expect(mapTip().textContent).toContain('先に指さして');
    expect(mapObservation().textContent).not.toMatch(/あおいろ|そらいろ|ラベル[AB]|ランキング|順位|平均|%|％/);
    for(const x of ['1','2','3','4','auto']){
      setTheme('gridMap',x);
      expect(theme('gridMap').value).toBe(x);
      expect(theme('share').value).toBe('4');
      expect(state.ao.progressSettings?.perTheme?.gridMap).toBe(x==='auto' ? x : Number(x));
      expect(state.ao.progressSettings?.route).toBe(13);
      expect(state.ao.gridMapProgress).toBe(a.gridMapProgress);
      expect(mapStatuses()).toEqual(first);
      expect(state.riku).toBe(b);
    }
    const updated=state.ao;
    switchTo('riku');
    expect(mapStatuses()).toEqual([['1','unobserved','未観察'],['2','independent','ひとりでできた'],
      ['3','unobserved','未観察'],['4','supported','手がかりでできた']]);
    expect(mapTip().dataset.gridMapHomeTip).toBe('4');
    expect(mapTip().textContent).toContain('→ ↑ →');
    setTheme('gridMap','3');
    expect(state.riku.progressSettings?.perTheme?.gridMap).toBe(3);
    expect(state.riku.gridMapProgress).toBe(b.gridMapProgress);
    expect(state.ao).toBe(updated);
    switchTo('ao');
    expect(theme('gridMap').value).toBe('auto');
    expect(mapStatuses()).toEqual(first);
    expect(mapTip().dataset.gridMapHomeTip).toBe('3');
  });

  it('全段階でひとりでできた後も得点化せず、運転手ごっこの役割交代をひとつ提案する',()=>{
    const done=shareRecord(1,0,[true]);
    state.ao={...state.ao,gridMapProgress:{1:done,2:done,3:done,4:done}};
    act(()=>root.render(<Setup/>));
    gate();
    expect(mapStatuses()).toEqual(['1','2','3','4'].map(l=>[l,'independent','ひとりでできた']));
    expect(mapObservation().textContent).not.toMatch(/100%|満点|達人|ランキング/);
    expect(mapObservation().querySelectorAll('[data-grid-map-home-tip]')).toHaveLength(1);
    expect(mapTip().dataset.gridMapHomeTip).toBe('review');
    expect(mapTip().textContent).toContain('指令を出す番');
    expect(tip().dataset.shareHomeTip).toBe('1');
  });

  it('旧保存から観察を推定せず、段階別の未観察と家庭の一言をゲートの先で表示する',()=>{
    state.ao={...state.ao,numbers:{'1':2,'2':2,'3':2},distance:35};
    const before=state.ao;
    act(()=>root.render(<Setup/>));
    expect(observation()).toBeNull();
    gate();
    expect(observation()?.textContent).toContain('学びの観察カード');
    expect(observationStatuses()).toEqual(['1','2','3','4'].map(l=>[l,'unobserved','未観察']));
    expect(observation()?.textContent).not.toMatch(/0点|ランキング|順位/);
    for(const label of ['対応','過不足','保存','等分']) expect(observation()?.textContent).toContain(label);
    expect(tip().dataset.shareHomeTip).toBe('1');
    expect(tip().textContent).toContain('1本ずつ');
    expect(observation().querySelectorAll('[data-share-home-tip]')).toHaveLength(1);
    expect(state.ao).toBe(before);
  });

  it('実際の完了だけを選択したパイロットに表示し、出題設定・途中保存・兄弟の記録を混ぜない',()=>{
    state.ao={...state.ao,distance:4,progressSettings:{preset:'first',route:33,perTheme:{bridge:3}},shareProgress:{
      1:shareRecord(1,1,[false,true]),
      2:shareRecord(0,2,[false,false]),
      3:shareRecord(0,0,[]),
    }};
    state.riku={...state.riku,shareProgress:{
      3:shareRecord(1,0,[true]),
      4:shareRecord(0,1,[false]),
    }};
    const a=state.ao,b=state.riku;
    act(()=>root.render(<Setup/>));
    gate();
    expect(observationStatuses()).toEqual([
      ['1','independent','ひとりでできた'],['2','supported','手がかりでできた'],
      ['3','unobserved','未観察'],['4','unobserved','未観察'],
    ]);
    expect(tip().dataset.shareHomeTip).toBe('2');
    expect(tip().textContent).toContain('あと何本いる？');
    expect(observation()?.textContent).not.toMatch(/あおいろ|そらいろ|ラベル[AB]|ランキング|順位|平均/);
    expect(theme('share').value).toBe('1');
    setTheme('share','4');
    expect(theme('share').value).toBe('4');
    expect(state.ao.progressSettings).toEqual({...a.progressSettings,perTheme:{bridge:3,share:4}});
    expect(state.ao.shareProgress).toBe(a.shareProgress);
    expect(state.ao.distance).toBe(a.distance);
    expect(tip().dataset.shareHomeTip).toBe('2');
    setTheme('share','auto');
    expect(theme('share').value).toBe('auto');
    expect(state.ao.progressSettings?.perTheme?.share).toBe('auto');
    expect(state.riku).toBe(b);

    switchTo('riku');
    expect(observationStatuses()).toEqual([
      ['1','unobserved','未観察'],['2','unobserved','未観察'],
      ['3','independent','ひとりでできた'],['4','supported','手がかりでできた'],
    ]);
    expect(tip().dataset.shareHomeTip).toBe('4');
    expect(tip().textContent).toContain('同じ数ずつ');
    expect(state.riku).toBe(b);
  });

  it('全段階に自力の記録がある場合も点数を付けず、別の場面で試す一言だけを表示する',()=>{
    const record=shareRecord(1,0,[true]);
    state.ao={...state.ao,shareProgress:{1:record,2:record,3:record,4:record}};
    act(()=>root.render(<Setup/>));
    gate();
    expect(observationStatuses()).toEqual(['1','2','3','4'].map(l=>[l,'independent','ひとりでできた']));
    expect(observation()?.textContent).not.toMatch(/100%|満点|達人|ランキング/);
    expect(tip().dataset.shareHomeTip).toBe('review');
    expect(observation().querySelectorAll('[data-share-home-tip]')).toHaveLength(1);
  });

  it('4路線×10駅。閲覧中の路線だけ変えても保存せず、次に遊べる位置だけ前後できる',()=>{
    state.ao={...state.ao,distance:13,stamps:3,brain:{'maze:1':2},stars:{'head:0':1}};
    const before=state.ao, sibling=state.riku;
    act(()=>root.render(<Setup/>));
    gate();
    expect(route('line').value).toBe('1');
    expect(select('[data-progress-earned]').getAttribute('data-progress-earned')).toBe('13');
    expect(select('[data-progress-route]').getAttribute('data-progress-route')).toBe('auto');
    expect(select('[data-progress-earned]').textContent).toContain('なごや');

    for(let i=0;i<4;i++){
      change('[data-progress-route-line]',String(i));
      expect([...route('stop').options].filter(o=>!o.disabled).map(o=>Number(o.value)))
        .toEqual(Array.from({length:10},(_,j)=>i*10+j));
      expect(state.ao).toBe(before);
    }
    change('[data-progress-route-stop]','36');
    expect(state.ao.progressSettings?.route).toBe(36);
    expect(select('[data-progress-route]').textContent).toContain('すばる');
    expect(withoutSettings(state.ao)).toEqual(withoutSettings(before));
    routeAction('prev');
    expect(state.ao.progressSettings?.route).toBe(35);
    routeAction('next');
    expect(state.ao.progressSettings?.route).toBe(36);
    routeAction('first');
    expect(state.ao.progressSettings?.route).toBe(0);
    expect(route('line').value).toBe('0');
    expect(select<HTMLButtonElement>('[data-progress-route-action=prev]').disabled).toBe(true);
    routeAction('last');
    expect(state.ao.progressSettings?.route).toBe(39);
    expect(route('line').value).toBe('3');
    expect(select<HTMLButtonElement>('[data-progress-route-action=next]').disabled).toBe(true);

    click('[data-progress-preset=first]');
    expect(state.ao.progressSettings).toMatchObject({preset:'first',route:39});
    routeAction('auto');
    expect(state.ao.progressSettings?.route).toBeUndefined();
    expect(route('line').value).toBe('1');
    expect(select('[data-progress-route]').textContent).toContain('なごや');
    expect(withoutSettings(state.ao)).toEqual(withoutSettings(before));
    expect(state.riku).toBe(sibling);
  });

  it('2周目以降の自動表示は実績の路線と一致し、駅指定だけを1周分に戻せる',()=>{
    state.ao={...state.ao,distance:67};
    act(()=>root.render(<Setup/>));
    gate();
    expect(route('line').value).toBe('2');
    expect(select('[data-progress-earned]').textContent).toContain('2周目');
    routeAction('next');
    expect(state.ao.progressSettings?.route).toBe(28);
    expect(state.ao.distance).toBe(67);
    routeAction('auto');
    expect(state.ao.progressSettings?.route).toBeUndefined();
    expect(route('line').value).toBe('2');
  });

  it('閲覧対象を変えても他枠へ設定を書かず、初期化だけが選んだ枠の設定を消す',()=>{
    act(()=>root.render(<Setup/>));
    gate();
    click('[data-progress-preset=challenge]');
    setTheme('bridge','4');
    routeAction('last');
    const ao=state.ao;
    switchTo('riku');
    expect(theme('bridge').value).toBe('auto');
    expect(select('[data-progress-route]').getAttribute('data-progress-route')).toBe('auto');
    setTheme('camera','2');
    routeAction('next');
    expect(state.riku.progressSettings).toMatchObject({preset:'auto',route:1,perTheme:{camera:2}});
    expect(state.ao).toBe(ao);
    click('[data-parent-reset-open]');
    click('[data-parent-reset-for] input[type=checkbox]');
    click('[data-parent-reset-confirm]');
    expect(resets).toHaveBeenCalledExactlyOnceWith('riku');
    expect(theme('camera').value).toBe('auto');
    expect(select('[data-progress-route]').getAttribute('data-progress-route')).toBe('auto');
    expect(state.ao).toBe(ao);
    switchTo('ao');
    expect(theme('bridge').value).toBe('4');
    expect(route('stop').value).toBe('39');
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
