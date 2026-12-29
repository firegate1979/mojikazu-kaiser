import {createContext, useContext, useState, type ComponentProps} from 'react';
import {HapticButton} from './HapticButton';

export const LessonAudio = createContext<{sound:boolean; voice:boolean; enable:()=>void}|null>(null);

type Props = Omit<ComponentProps<typeof HapticButton>, 'children'|'onClick'> & {
  onReplay:()=>void; caption?:string; voiceAllowed?:boolean; visualReplay?:boolean;
};

export function LessonListen({onReplay, caption, voiceAllowed=true, visualReplay=false, className='', label='きく', disabled, ...props}:Props) {
  const audio=useContext(LessonAudio);
  const muted=audio?.sound===false;
  const silent=!visualReplay && (audio ? !audio.voice : !voiceAllowed);
  const [shown,setShown]=useState(false);
  const name=muted?'おとを だす':silent?'おだいを みる':label;
  const visible=muted||silent||visualReplay?name:'きく';
  return <span className="lesson-listen-wrap">
    <HapticButton {...props} className={className+' lesson-listen'+(muted?' lesson-sound':'')}
      label={name} disabled={disabled&&!muted&&!silent} onClick={()=>{
        if(muted) audio.enable();
        else if(silent) setShown(true);
        else onReplay();
      }}><span aria-hidden="true">{muted?'🔇':silent?'👀':'👂'}</span>{visible}{muted&&<span aria-hidden="true">🔊</span>}</HapticButton>
    {silent && !muted && shown && <span className="lesson-caption" role="status">{caption??'こえ オフ · えを みよう'}</span>}
  </span>;
}
