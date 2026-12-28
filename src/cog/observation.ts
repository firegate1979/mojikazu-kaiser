import {createContext,useContext,useLayoutEffect,useRef} from 'react';
import {kanaClusters} from '../learning/kanaFoundation';
import type {KaiserObservation} from './localReport';
import type {KaiserError,KaiserRt} from './protocol';

export const CogObservationContext=createContext<(observation:KaiserObservation)=>void>(()=>{});
export function useFirstCogAnswer(key:KaiserError) {
  const record=useContext(CogObservationContext);
  const handled=useRef(false);
  return (occurred:boolean)=>{
    if(handled.current)return;
    handled.current=true;record({error:{key,occurred}});
  };
}
export function useCogPlanning(key:KaiserRt,locked:boolean) {
  const record=useContext(CogObservationContext);
  const unblocked=useRef<number|undefined>(undefined),handled=useRef(false);
  useLayoutEffect(()=>{
    unblocked.current=locked||document.hidden?undefined:performance.now();
    const visibility=()=>{unblocked.current=locked||document.hidden?undefined:performance.now()};
    document.addEventListener('visibilitychange',visibility);
    return ()=>document.removeEventListener('visibilitychange',visibility);
  },[locked]);
  return ()=>{
    if(handled.current||unblocked.current===undefined)return;
    handled.current=true;
    record({planning:{key,ms:Math.max(1,performance.now()-unblocked.current)}});
  };
}
export const kanaClusterSlip=(answer:string,choice:string)=>
  answer!==choice&&kanaClusters.some(group=>group.includes(answer)&&group.includes(choice));
