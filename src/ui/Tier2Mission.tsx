import {BalanceMission} from './BalanceMission';
import {FoldMission} from './FoldMission';
import type {Tier2Input,Tier2Question} from '../game/tier2Practice';

type Props={question:Tier2Question;progress?:Tier2Input;onProgress?:(input:Tier2Input)=>void;
  onCommit?:(first:boolean,energy:1|2|4,slips?:number)=>void;
  onSolve:(first:boolean,energy:1|2|4,slips?:number)=>void;voiceAllowed?:boolean;reduced?:boolean};
export function Tier2Mission({question,...props}:Props){
  return question.kind==='balance'?<BalanceMission question={question} {...props}/>:<FoldMission question={question} {...props}/>;
}
