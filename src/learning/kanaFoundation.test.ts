import {describe,expect,it} from 'vitest';
import {kana} from './curriculum';
import {voiceIds} from '../audio/voice';
import {kanaDictionary,kanaLetters,kanaVoices,type KanaLetter} from './kanaDictionary';
import {earlyKanaDistractor,familiarKana,kanaClusters,kanaStart,planKana,recordKana,validKanaPlan,type KanaPlan} from './kanaFoundation';
import {commitFoundation,newFoundation,planLesson,readFoundation} from './foundation';
import {boardFoundationId,frozenFoundation,rememberKanaAttempt} from '../game/foundationSlots';
import {makeSugorokuRun,prepareBoardStudy} from '../game/save';
import {newPilotSave} from '../game/pilotProfiles';
import {seek} from '../../browser-tests/tier1';

const read = {kind:'read'} as const;
const rng = (seed:number) => () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 2 ** 32);
const planAt = (letter:KanaLetter,level:number,seed=0) =>
  planKana({...kanaStart,turn:level>=7?1:0,priority:[letter],letters:level?{[letter]:{level}}:{}},'auto',rng(seed));

describe('kana foundations',()=>{
  it('has a model, morae and recorded speech for every canonical letter',()=>{
    expect(kanaLetters).toEqual(kana);
    expect(kanaClusters).toHaveLength(7);
    for(const entry of Object.values(kanaDictionary)) {
      expect(entry.picture).toBeTruthy();
      expect(entry.morae.join('')).toBe(entry.word);
      expect(entry.morae[entry.target]).toBe(entry.letter);
      if (entry.letter==='を'||entry.letter==='ん') expect(entry.target).toBeGreaterThan(0);
      else {
        expect(entry.target).toBe(0);
        expect(entry.morae.length).toBeGreaterThanOrEqual(2);
        expect(entry.morae.length).toBeLessThanOrEqual(3);
        expect(entry.word).not.toMatch(/[ゃゅょっー]/);
      }
    }
    for(const line of kanaVoices()) expect(voiceIds(line),line).toBeDefined();
  });

  it('offers valid distant choices from all 46 letters even with no other introduced letters',()=>{
    for(const letter of kanaLetters) for(let level=0;level<=8;level++) for(let seed=0;seed<20;seed++) {
      const plan=planAt(letter,level,seed);
      expect(plan.letter).toBe(letter);
      expect(validKanaPlan(plan)).toBe(true);
      if (plan.stage==='K1') {
        expect(plan.choices.filter(choice=>choice!==letter).every(choice=>earlyKanaDistractor(letter,choice))).toBe(true);
      }
      const cluster=kanaClusters.find(cluster=>cluster.includes(letter));
      if (level===8&&cluster) expect(plan.choices.filter(choice=>choice!==letter&&cluster.includes(choice))).toHaveLength(1);
    }
  });

  it('requires real play, fades the model, and compares a similar pair before four choices',()=>{
    let state={...kanaStart,priority:['ぬ'] as KanaLetter[]};
    const apply=(result:Parameters<typeof recordKana>[3],session='first')=>{
      const level=state.letters['ぬ']?.level??0;
      state=recordKana(state,planAt('ぬ',level),session,result,'auto');
    };
    expect(planAt('ぬ',0)).toMatchObject({stage:'K0',choices:[]});
    apply('kana-explored');
    expect(planAt('ぬ',1).choices).toHaveLength(2);
    apply('kana-supported');
    apply('kana-unavailable');
    expect(state.letters['ぬ']).toEqual({level:1,slips:1});
    apply('kana-independent');
    expect(planAt('ぬ',2).choices).toHaveLength(3);
    for(let level=2;level<=5;level++) apply('kana-independent');
    expect(state.letters['ぬ']).toEqual({level:6,session:'first'});
    apply('kana-independent');
    expect(familiarKana(state)).toEqual([]);
    apply('kana-independent','second');
    expect(familiarKana(state)).toEqual(['ぬ']);
    expect(planAt('ぬ',7)).toMatchObject({stage:'K2',comparison:true});
    apply('kana-compared');
    expect(planAt('ぬ',8)).toMatchObject({stage:'K3',choices:expect.arrayContaining(['ぬ'])});
    apply('kana-supported');apply('kana-supported');
    expect(state.letters['ぬ']).toEqual({level:1});
  });

  it('introduces あ and お, then alternates seven familiar reviews with three practice turns',()=>{
    let state=kanaStart;
    for(const letter of ['あ','お'] as const) {
      const plan=planKana(state,'auto',rng(1));
      expect(plan).toMatchObject({letter,stage:'K0'});
      state=recordKana(state,plan,'s','kana-explored','auto');
    }
    expect(planKana(state,'auto',rng(5)).stage).toBe('K1');
    const letters=Object.fromEntries([...('あおいぬすしかさめにくまねこつき')].map(letter=>[letter,{level:8}]));
    state={...kanaStart,letters};
    const review:string[]=[];
    for(let i=0;i<10;i++) {
      const plan=planKana(state,'auto',rng(i),'session'+i);
      if(plan.stage==='K3') review.push(plan.letter);
      state=recordKana(state,plan,'session'+i,plan.stage==='K3'?'kana-independent':plan.stage==='K0'?'kana-explored':'kana-independent','auto');
    }
    expect(review).toHaveLength(7);
    const allFamiliar={...kanaStart,letters:Object.fromEntries(kanaLetters.map(letter=>[letter,{level:8}]))};
    expect(planKana(allFamiliar,'auto',rng(1))).toMatchObject({stage:'K3'});
    expect(planKana(allFamiliar,'on',rng(1))).toMatchObject({stage:'K1'});
  });

  it('introduces the 12 reading words’ letters before the rest of the syllabary',()=>{
    let state=kanaStart;
    const introduced:KanaLetter[]=[];
    for(let i=0;introduced.length<46 && i<1800;i++){
      const plan=planKana(state,'auto',rng(i),'s'+i);
      if(plan.level===0)introduced.push(plan.letter);
      const result=plan.level===0?'kana-explored':plan.comparison?'kana-compared':'kana-independent';
      state=recordKana(state,plan,'s'+i,result,'auto');
    }
    const priority=[...'あおいぬすしかさめにくまねこつきなる'];
    expect(introduced).toEqual([...priority,...kanaLetters.filter(letter=>!priority.includes(letter))]);
  });

  it('eventually introduces, compares and reviews all 46 letters',()=>{
    let state=kanaStart;
    for(let i=0;i<1800;i++) {
      const session='s'+i;
      const plan=planKana(state,'auto',rng(i),session);
      const result=plan.stage==='K0'?'kana-explored':plan.comparison?'kana-compared':'kana-independent';
      state=recordKana(state,plan,session,result,'auto');
    }
    expect(familiarKana(state)).toEqual(kanaLetters);
    expect(Object.values(state.letters).every(letter=>letter.level===8)).toBe(true);
  });

  it('freezes a regular voiced switch, preserves support through reload, and settles once',()=>{
    const base=newPilotSave('ao');
    const run=seek({...makeSugorokuRun(base,()=>0,true,3,7),atPlay:1},'switch');
    const state={...newFoundation('ao'),kanaProgress:{...kanaStart,letters:{あ:{level:1}},priority:['あ' as const]}};
    const started=prepareBoardStudy({...base,foundationV1:state,sugoroku:run});
    const id=boardFoundationId(run), lesson=frozenFoundation(started,'board',id)!;
    const plan=lesson.plan as KanaPlan;
    expect(plan).toMatchObject({kind:'kana',stage:'K1',letter:'あ'});
    const wrong=plan.choices.find(choice=>choice!=='あ')!;
    const changed=rememberKanaAttempt(started,id,{wrong});
    const loaded=readFoundation(JSON.parse(JSON.stringify(changed.foundationV1)),'ao')!;
    expect(loaded.lessons.board).toMatchObject({plan,kanaAttempt:{helped:true,wrong}});
    const finished=commitFoundation(loaded,lesson,'s','kana-supported');
    expect(commitFoundation(finished,lesson,'s','kana-independent')).toBe(finished);
    expect(finished.kanaProgress?.letters.あ?.level).toBe(1);
    expect(finished.window).toEqual([]);
    expect(planLesson('riku',newFoundation('riku'),read,1)).toBeUndefined();
  });
});
