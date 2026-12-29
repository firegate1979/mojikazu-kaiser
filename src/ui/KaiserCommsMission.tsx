import {useEffect, useRef, useState} from 'react';
import {sound} from '../audio/sound';
import {appleCards, colorBoxes, commsItem, kotobaLines, positions, roleReview, type KotobaPlan, type KotobaResult} from '../learning/kotoba';
import {BearAction} from './BearAction';
import {LessonListen} from './LessonListen';
import {HapticButton} from './HapticButton';
import {useFirstCogAnswer} from '../cog/observation';

type Props = {plan:KotobaPlan; voiceAllowed:boolean; reduced:boolean; assisted?:boolean;
  onAssist?:()=>void; onSolve:(result:KotobaResult)=>void};

function BoxScene({position}:{position:number}) {
  return <span className="kotoba-box" data-position={position}><i>📦</i><b>🤖</b></span>;
}

export function KaiserCommsMission({plan,voiceAllowed,reduced,assisted,onAssist,onSolve}:Props) {
  const item=commsItem(plan);
  const position=plan.domain==='listen'&&plan.stage===1;
  const roles=plan.domain==='listen'&&plan.stage===2;
  const twoSteps=plan.domain==='listen'&&plan.stage===3;
  const dialogue=plan.domain==='dialogue'&&plan.stage===1;
  const [phase,setPhase]=useState<'question'|'model'|'echo'|'command'|'done'>('question');
  const [selected,setSelected]=useState<number>();
  const [apple,setApple]=useState<number>();
  const [robot,setRobot]=useState<number>();
  const [feedback,setFeedback]=useState('');
  const [wrong,setWrong]=useState<number>();
  const [attempts,setAttempts]=useState(0);
  const misses=useRef(0);
  const [caption,setCaption]=useState(!voiceAllowed);
  const heard=useRef(false);
  const caregiverPrompt=useRef<HTMLParagraphElement>(null);
  const supported=useRef(!!assisted);
  const locked=useRef(false);
  const finished=useRef(false);
  const mounted=useRef(false);
  const playback=useRef(0);
  const finishTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const observeRole=useFirstCogAnswer('kotobaRoleReversal');
  const finishRef=useRef(onSolve);
  finishRef.current=onSolve;
  const result=useRef<KotobaResult>('kotoba-practice');

  async function ask() {
    const attempt=++playback.current;
    const ok=await sound.playStory([item.prompt]);
    if(mounted.current && attempt===playback.current) {
      heard.current ||= ok;
      setCaption(!heard.current);
    }
  }
  useEffect(()=>{
    mounted.current=true;
    return ()=>{
      mounted.current=false;
      playback.current++;
      clearTimeout(finishTimer.current);
    };
  },[]);
  useEffect(()=>{
    if(locked.current)return;
    if(voiceAllowed) void ask();
    else {
      playback.current++;
      setCaption(true);
    }
  },[item.prompt,voiceAllowed]);

  function finish(celebrate=false) {
    if(!mounted.current || !locked.current || finished.current) return;
    finished.current=true;
    clearTimeout(finishTimer.current);
    const outcome=result.current;
    setPhase('done');
    sound.say(kotobaLines.nice);
    if(celebrate) finishTimer.current=setTimeout(()=>finishRef.current(outcome),700);
    else finishRef.current(outcome);
  }
  function help(chosen:string,correct:string) {
    supported.current=true;
    onAssist?.();
    const count=++misses.current;
    setAttempts(count);
    const ending=count===1?[kotobaLines.again]:[kotobaLines.answer,correct];
    setFeedback([kotobaLines.other+chosen,...ending].join(' '));
    void sound.playStory([kotobaLines.other,chosen,...ending]);
  }
  async function correct(answer:number) {
    locked.current=true;
    setFeedback('');
    result.current=supported.current?'kotoba-supported':
      plan.domain==='listen' && (!voiceAllowed||!heard.current) ? 'kotoba-practice' : 'kotoba-independent';
    if(position) {
      setRobot(answer);
      setPhase('command');
      sound.say(kotobaLines.command);
    } else if(dialogue) {
      setPhase('model');
      const version=++playback.current;
      const model=item.correct===0 && plan.item===0 ? ['かして！','いいよ！','ありがとう！'] : [item.cards[answer].line];
      await sound.playStory(model);
      if(!mounted.current||finished.current||version!==playback.current)return;
      setPhase('echo');
      sound.say(kotobaLines.echo);
      finishTimer.current=setTimeout(()=>finish(true),3000);
    } else finish();
  }
  function choose(i:number) {
    if(locked.current||phase!=='question')return;
    setWrong(i);
    if(twoSteps) {
      if(apple===undefined) {
        if(i===Math.floor(item.correct/2)) {setApple(i);setFeedback('');setWrong(undefined);misses.current=0;setAttempts(0);}
        else help(appleCards[i].line,appleCards[Math.floor(item.correct/2)].line);
      } else if(i===item.correct%2) void correct(i);
      else help(colorBoxes[i].line,colorBoxes[item.correct%2].line);
      return;
    }
    if(dialogue && selected!==i) {
      setSelected(i);
      sound.say(item.cards[i].line);
      return;
    }
    if(roles&&heard.current&&voiceAllowed&&!supported.current) observeRole(i!==item.correct);
    if(i===item.correct) void correct(i);
    else {
      help(item.cards[i].line,item.cards[item.correct].line);
      setSelected(undefined);
    }
  }
  const cards=twoSteps&&apple!==undefined?colorBoxes:item.cards;
  const stage=(plan.domain==='listen'?'L':'D')+(plan.stage+1);
  const correctIndex=twoSteps ? apple===undefined?Math.floor(item.correct/2):item.correct%2 : item.correct;
  return <section className="kotoba-panel" data-kotoba-stage={stage} data-kotoba-phase={phase}>
    <header className="comms-header"><h2>{plan.domain==='dialogue'?'やりとり':'ききとり'}</h2></header>
    {phase==='question'&&<LessonListen className="comms-listen" onVisualReplay={()=>caregiverPrompt.current?.focus({preventScroll:true})} voiceAllowed={voiceAllowed} label="もういちど きく" caption={item.prompt} onReplay={()=>void ask()}/>}
    {phase==='question'&&<p className="kotoba-prompt" ref={caregiverPrompt} tabIndex={-1}>{caption && plan.domain==='listen' && <small className="caregiver-cue">おうちのひとと いっしょに</small>}{caption || plan.domain==='dialogue'?item.prompt:
      twoSteps && apple!==undefined ? 'どの はこかな？' : 'きいて、えを えらぼう！'}</p>}
    {item.scene&&<div className="kotoba-scene" aria-label="おはなしの え">{item.scene}</div>}
    {phase==='question'&&<div className="kotoba-choices">
      {plan.order.map(i=><HapticButton key={i} className="kotoba-choice" label={position?positions[i]:cards[i].line}
        data-choice={i} data-feedback={!feedback?undefined:i===wrong?'wrong':attempts>1&&i===correctIndex?'correct':undefined} selected={dialogue?selected===i:undefined} onClick={()=>choose(i)}>
        {position?<BoxScene position={i}/>:roles?<span className="kotoba-roles">
          {cards[i].art.split(' ').map((part,i)=><span key={i}>{part}</span>)}
        </span>:<span className="comms-art" style={cards[i].color?{background:cards[i].color}:undefined} data-small={twoSteps&&apple===undefined&&i===1||undefined}>
          <i data-blue-car={cards[i].line==='あおい くるま。'||undefined}>{cards[i].art.startsWith('🐻 ')&&['たべてる。','ねてる。'].includes(cards[i].line)
            ? <BearAction eating={cards[i].line==='たべてる。'}/> : cards[i].art}</i>
        </span>}
        {dialogue&&<b>{cards[i].line}</b>}
      </HapticButton>)}
    </div>}
    {feedback&&phase==='question'&&<p role="status" className="kotoba-feedback">{feedback}</p>}
    {roles&&feedback&&phase==='question'&&<HapticButton onClick={()=>sound.say(roleReview[plan.item])}>👂 いいかえて きく</HapticButton>}
    {phase==='command'&&<><p>{kotobaLines.command}</p><BoxScene position={robot??0}/>
      <div className="kotoba-choices">{positions.map((p,i)=><HapticButton key={p} onClick={()=>{
        setRobot(i);
        sound.say(item.cards[i].line);
        clearTimeout(finishTimer.current);
        finishTimer.current=setTimeout(finish,1000);
      }}>{p}</HapticButton>)}</div>
    </>}
    {phase==='model'&&<p>{plan.item===0?'「かして！」 → 「いいよ！」 → 「ありがとう！」':item.cards[item.correct].line}</p>}
    {phase==='echo'&&<div className="kotoba-echo" data-reduced={reduced||undefined}><i aria-hidden="true"/><p>{kotobaLines.echo}</p></div>}
    {(phase==='model'||phase==='echo'||phase==='command')&&<HapticButton className="gold" onClick={()=>finish()}>つぎへ</HapticButton>}
    {phase==='done'&&<p role="status">{kotobaLines.nice}</p>}
  </section>;
}
