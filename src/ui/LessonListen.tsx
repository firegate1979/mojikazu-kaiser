import {createContext, useContext, useState, type ComponentProps} from 'react';
import {PlayCue} from './PlayCue';
import {HapticButton} from './HapticButton';

export const LessonAudio = createContext<{sound:boolean; voice:boolean; enable:()=>void}|null>(null);

type Props = Omit<ComponentProps<typeof HapticButton>, 'children'|'onClick'> & {
  onReplay:()=>void; caption?:string; voiceAllowed?:boolean; visualReplay?:boolean; onVisualReplay?:()=>void;
};

export function LessonListen({onReplay, caption, voiceAllowed=true, visualReplay=false, className='', label='きく', disabled, onVisualReplay, ...props}:Props) {
  const audio=useContext(LessonAudio);
  const muted=audio?.sound===false;
  const silent=!visualReplay && (audio ? !audio.voice : !voiceAllowed);
  const [shown,setShown]=useState(false);
  const name=muted?'おとを だす':silent?'おだいを みる':label;
  return <span className="lesson-listen-wrap">
    <HapticButton {...props} className={className+' lesson-listen'+(muted?' lesson-sound':'')}
      label={name} disabled={disabled&&!muted&&!silent} onClick={()=>{
        if(muted) audio.enable();
        else if(silent) {
          if(onVisualReplay) onVisualReplay();
          else setShown(true);
        }
        else onReplay();
      }}>{silent&&!muted?<span aria-hidden="true">👀</span>:<PlayCue name={muted?'muted':'ear'}/>}
      {name}{muted&&<PlayCue name="listen"/>}</HapticButton>
    {silent && !muted && shown && <span className="lesson-caption" role="status">{caption??'こえ オフ · えを みよう'}</span>}
  </span>;
}
