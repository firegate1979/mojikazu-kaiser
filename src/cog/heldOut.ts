import {kanaDictionary,type KanaLetter} from '../learning/kanaDictionary';
import {projectHouse,type BlockHouse,type Projection} from '../learning/spatial';
import {mirrorTurntable,rotateTurntable} from '../learning/spatialTurntable';
import {probeAnchor,type CogForm,type CogItem,type KaiserProbeKey} from './protocol';

export type Answer = string|Projection|BlockHouse;
type Base = {key:KaiserProbeKey;prompt:string};
export type CheckTask =
  | Base & {kind:'memory';sequence:readonly number[]}
  | Base & {kind:'choice';display:string;choices:Answer[];answer:number;flash?:number;house?:BlockHouse;audio?:string;balance?:readonly [string,string,string]};

const forms=['A','B','C'] as const;
const sequences=[[1,10,3,8,5],[9,2,11,4,6],[0,7,9,2,5]] as const;
const hues=[['🔷','🟣','⭐'],['🟢','🔶','🌙'],['🟥','🟦','⚪']] as const;
const spots=[[1,12,22,34,44],[4,16,20,31,42],[0,14,27,32,46]] as const;
const heights=[
  [2,1,0,0,0,3,0,1,0,0,1,0,0,0,2,0],
  [0,3,0,0,2,0,1,0,0,1,0,2,0,0,0,1],
  [0,0,3,0,1,2,0,0,0,0,1,0,2,0,0,0],
] as const;
const speech=[
  ['き','う','た','り','と','け','ゆ'],
  ['か','に','へ','ま','や','こ','な'],
  ['は','も','ゆ','な','は','と','も'],
] as const;
const memoryKeys=['mem2','mem3','mem4','mem5'] as const;
export type CheckSection='memory'|'rule'|'space'|'number'|'sound';
export type CheckSettings={memory:number; rule:number; space:number; number:number; sound:number};
export const sections:readonly CheckSection[]=['memory','rule','space','number','sound'];
export function firstTask(form:CogForm,section:CheckSection,settings:CheckSettings,voice:boolean) {
  if (section==='memory') return heldOutTask(form,settings.memory<=1?'mem2':'mem3');
  const key=section==='sound'&&!voice?'visual':section;
  return heldOutTask(form,(key+(settings[section]>=3?2:1)) as KaiserProbeKey);
}
export function harderOrEasier(form:CogForm,task:CheckTask,success:boolean,trial:number) {
  if (task.kind==='memory') {
    const i=memoryKeys.indexOf(task.key as typeof memoryKeys[number]);
    return success&&i>=0&&i<3?heldOutTask(form,memoryKeys[i+1]):undefined;
  }
  if (trial||(!task.key.startsWith('rule')&&!task.key.startsWith('space'))) return;
  if (task.key.endsWith('1')===success) return heldOutTask(form,(task.key.slice(0,-1)+(success?2:1)) as KaiserProbeKey);
}
export const fallbackVisual=(form:CogForm,task:CheckTask)=>heldOutTask(form,task.key==='sound2'?'visual2':'visual1');

export function heldOutTask(form:CogForm,key:KaiserProbeKey):CheckTask {
  const i=forms.indexOf(form);
  const [a,b,c]=hues[i];
  const choice=(prompt:string,display:string,correct:Answer,wrong:Answer[],extra?:Partial<Extract<CheckTask,{kind:'choice'}>>):CheckTask=>{
    const choices=[...wrong], answer=(i+key.length)% (wrong.length+1);
    choices.splice(answer,0,correct);
    return {key,kind:'choice',prompt,display,choices,answer,...extra};
  };
  switch(key){
    case 'mem2':case 'mem3':case 'mem4':case 'mem5':
      return {key,kind:'memory',prompt:'ひかった じゅんに タッチ！',sequence:sequences[i].slice(0,Number(key.at(-1)))};
    case 'rule1':
      return choice('つぎは どれ？',[a,a,b,a,a,b,a,'❔'].join(' '),a,[b,c]);
    case 'rule2':
      return choice('いちばん おもいのは どれ？','',a,[b,c],{balance:[a,b,c]});
    case 'space1':case 'space2': {
      const palette=['blue','red','yellow'] as const;
      const house:BlockHouse={cols:4,rows:4,stacks:heights[i].map((n,p)=>Array.from({length:n},(_,h)=>palette[(p+h+i)%3]))};
      if(key==='space1'){
        return choice('みぎから みた かたちは？','📷 ⬅',projectHouse(house,'right'),
          [projectHouse(house,'front'),projectHouse(house,'top'),projectHouse(mirrorTurntable(house),'right')],{house});
      }
      const turns=(i===1?2:1);
      return choice('やじるしの ほうへ まわすと？',turns===1?'↻ ひとつ':'↻ ふたつ',rotateTurntable(house,turns),
        [rotateTurntable(mirrorTurntable(house),turns),house,rotateTurntable(house,3)],{house});
    }
    case 'number1':{
      const n=i+3;
      const locations:readonly number[]=spots[i].slice(0,n);
      const display=Array.from({length:49},(_,p)=>locations.includes(p)?'★':' ').join('');
      return choice('ほしは いくつ？',display,String(n),[String(n-1),String(n+1),String(n+2)],{flash:850});
    }
    case 'number2':{
      const held=i+2;
      return choice('かくれた ほしは いくつ？','★'.repeat(held)+'　▣'+'　ぜんぶ 7',String(7-held),
        [String(9-held),String(8-held),String(6-held)]);
    }
    case 'sound1':case 'sound2': {
      const [head,w1,w2,tail,word,w3,w4]=speech[i];
      const first=key==='sound1';
      const letter:KanaLetter=first?head:tail;
      const wrong=first?[w1,w2]:[w3,w4];
      return choice(first?'さいしょが この おとは？':'さいごが この おとは？','🔊',
        kanaDictionary[first?head:word].picture,wrong.map(k=>kanaDictionary[k].picture),{audio:kanaDictionary[letter].voice.tile});
    }
    case 'visual1':return choice('おなじ かたちは？',a+' '+b,a+' '+b,[b+' '+a,a+' '+c]);
    case 'visual2':return choice('おなじ もようは？',c+' '+a+' '+b,c+' '+a+' '+b,[a+' '+c+' '+b,c+' '+b+' '+a]);
  }
}

export function reportItem(form:CogForm,task:CheckTask,hit:boolean,firstMs?:number,solveMs?:number):CogItem {
  const id=form+'.'+task.key;
  const {label:_,...anchor}=probeAnchor('kaiser',form,id)!;
  return {id,...anchor,ind:hit?1:0,firstMs,solveMs};
}
