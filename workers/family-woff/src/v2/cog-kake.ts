import {probeAnchor,type CogApp,type CogForm,type CogRt,type ProbeDomain} from '../../../../src/cog/protocol';

const anchors={
  inverseAdd:['Gf-RQ',76,0.33,'たし算の逆算'],
  inverseMul:['Gf-RQ',100,0.33,'九九の逆算'],
  inverseDiv:['Gf-RQ',104,0.33,'わり算の逆算'],
  mentalStep:['Gwm-num',83,0.33,'たしてひく途中の数'],
  mentalCarry:['Gwm-num',95,0.33,'2桁の繰り上がりと引き算'],
  mentalChange:['Gwm-num',105,0.33,'100からのおつり'],
  mentalGift:['Gwm-num',112,0.33,'おみやげ算の部分積'],
  recallAdd:['Gq',74,0.33,'既習の加減と数の構成'],
  recallSmall:['Gr/Gs-N',90,0.33,'既習の九九・一桁前半'],
  recallLarge:['Gr/Gs-N',98,0.33,'既習の九九・一桁後半'],
  recallDiv:['Gr/Gs-N',104,0.33,'既習のわり算'],
  matrix1:['Gf',78,0.25,'2×2の紋章マトリクス'],
  matrix2:['Gf',108,0.25,'3×3の紋章マトリクス'],
  fold1:['Gv',80,0.25,'おりがみ花火・1回折り'],
  fold2:['Gv',110,0.25,'おりがみ花火・2回折り'],
  reverse3:['Gwm',78,0.08,'光の石・逆順3個'],
  reverse4:['Gwm',94,0.08,'光の石・逆順4個'],
  reverse5:['Gwm',112,0.08,'光の石・逆順5個'],
} as const satisfies Record<string,readonly [ProbeDomain,number,number,string]>;

export function probeDefinition(app:CogApp,form:CogForm,id:string) {
  if(app==='kake'&&id.startsWith(form+'.')){
    const key=id.slice(2);
    if(Object.hasOwn(anchors,key)){
      const [domain,anchorMonths,guess,label]=anchors[key as keyof typeof anchors];
      return {domain,anchorMonths,guess,label};
    }
  }
  return probeAnchor(app,form,id);
}

export const kakeErrorNotes={
  regroupCarry10:['10のまとまりを更新し忘れる場面','一の位を計算したあと、できた十のまとまりを指で示してみましょう。'],
  offByOne:['答えが1つ前後する場面','最後の一つを指さし、数え始めと数え終わりを一緒に確かめましょう。'],
  tableNeighbor:['隣の九九と入れ替わる場面','正しい組の数を絵にして、隣の式とどこが一つ違うか見てみましょう。'],
  partialStepDrop:['大きなかけ算で一部の積が抜ける場面','十のまとまりと一の位の積を別に置き、さいごに合わせてみましょう。'],
  opOrRemainderErr:['演算の記号や商・余りで迷う場面','記号を先に読み、分けた組と残った個数を別々に指さしましょう。'],
} as const;
export const kakeRtGroups={
  kukuSmall:'九九 2〜5の段',kukuLarge:'九九 6〜9の段',kukuBase:'1・10の段',continent:'大陸 11〜19の段',division:'わり算',
  s0:'10のまとまり・基本加減',s1:'繰り上がり・繰り下がり',s2:'何十の加減',
  s3:'2桁の加減',s4:'繰り上がりのある2桁',s5:'100をまたぐ加減',
} as const;
type Group=keyof typeof kakeRtGroups;

export function kakeResponseTimes(rows:ReadonlyMap<string,CogRt>) {
  const groups=(Object.keys(kakeRtGroups) as Group[]).flatMap(key=>{
    const r=rows.get(key);
    if(!r||r.n<5)return [];
    const meanLog=r.logSum/r.n;
    return [{key,label:kakeRtGroups[key],n:r.n,meanMs:Math.round(Math.exp(meanLog)),
      spreadLog:Math.sqrt(Math.max(0,(r.logSqSum-r.n*meanLog**2)/(r.n-1)))}];
  });
  const small=rows.get('kukuSmall'), large=rows.get('kukuLarge');
  const sizeRatio=small&&large&&small.n>=10&&large.n>=10 ?
    Math.exp(large.logSum/large.n-small.logSum/small.n):null;
  return groups.length ? {groups,sizeRatio} : undefined;
}
