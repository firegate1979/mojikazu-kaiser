import type { Move } from './moves';

export const weaponStyles = [
  'saber','lance','drill','cannon','beam','saber','cannon','cross','saber','lance','drill','cannon','hammer','thunder',
] as const;
export type FightStyle = typeof weaponStyles[number];
export const styleFor = (weapon: number): FightStyle => weaponStyles[weapon] ?? 'saber';

export type PoseName = 'saberUp'|'saberDown'|'saberSide'|'guard'|'thrust'|'aim'|'tuck'|'land'|'dash'
  |'jab'|'upper'|'tornado'|'dive'|'heavyUp'|'heavyDown'|'heavySweep'|'low';
type Root = 'step'|'spin'|'hop'|'slide'|'flip';
export type Technique = {
  label: string; duration: number; hits: readonly number[]; cancel: number; weight: number;
  keys: readonly [PoseName, PoseName, PoseName]; root: Root; move: Move;
  lift?: boolean;
};

function tech(label: string, duration: number, hits: number[], weight: number, wind: PoseName, contact: PoseName,
  root: Root = 'step', move: Move = 'weapon', lift = false, cancel?: number): Technique {
  return {label,duration,hits,cancel:cancel ?? Math.min(duration,hits.at(-1)!+60),weight,keys:[wind,contact,'land'],root,move,lift};
}

type Profile = {
  mid: readonly [Technique,Technique,Technique,Technique]; high: Technique; low: Technique;
  counter: Technique; shot: string; fx: 'slash'|'thrust'|'multi'|'shockwave'|'kick'|'blast';
  reach: number; stop: number; shake: number;
};
export const styles: Record<FightStyle, Profile> = {
  saber: {
    mid:[tech('ふみこみ袈裟斬り',260,[125],.45,'saberUp','saberDown'),
      tech('逆手斬り上げ',280,[135],.45,'saberDown','saberUp'),
      tech('回転横一閃',340,[180],.6,'guard','saberSide','spin'),
      tech('クロススラッシュ',520,[205,285],.5,'saberSide','saberDown','step','weapon',false,415)],
    high:tech('ジャンピング兜割り',410,[220],1,'tuck','saberDown','hop','dive'),
    low:tech('回転ローカット',300,[150],.7,'saberSide','low','spin','spin'),
    counter:tech('電光居合斬り',420,[150],1.8,'guard','saberSide'),
    shot:'光波スラッシュ',fx:'slash',reach:3.3,stop:1,shake:.8,
  },
  lance: {
    mid:[tech('高速突き',240,[110],.45,'guard','thrust'),
      tech('二段突き',290,[105,170],.45,'guard','thrust'),
      tech('水車薙ぎ',350,[175],.6,'saberUp','saberSide','spin'),
      tech('貫通突撃',510,[235],.5,'guard','thrust','slide')],
    high:tech('急降下突き',435,[245],1,'tuck','thrust','flip','dive'),
    low:tech('長柄の足払い',315,[175],.7,'guard','low','slide','spin'),
    counter:tech('電光貫通突き',405,[135],1.8,'guard','thrust'),
    shot:'胸部カイザービーム',fx:'thrust',reach:4.35,stop:.85,shake:.66,
  },
  drill: {
    mid:[tech('ドリルストレート',260,[125],.45,'guard','thrust'),
      tech('二段えぐり',315,[125,195],.45,'dash','thrust'),
      tech('ドリルアッパー',370,[110,150,190,230],.6,'guard','upper','hop','weapon',true),
      tech('ドリルスタンプ',525,[255],.5,'tuck','heavyDown','hop')],
    high:tech('メテオドリルダイブ',465,[200,245],1,'tuck','thrust','flip','dive'),
    low:tech('削岩スライディング',325,[140,195],.7,'dash','low','slide','spin'),
    counter:tech('電光ドリルアッパー',410,[160],1.8,'guard','upper','hop','weapon',true),
    shot:'胸部カイザービーム',fx:'multi',reach:3.1,stop:.78,shake:.7,
  },
  hammer: {
    mid:[tech('重撃振りおろし',300,[155],.45,'heavyUp','heavyDown'),
      tech('返し打ち',320,[170],.45,'heavyDown','heavyUp'),
      tech('大回転なぎ払い',380,[210],.6,'heavyUp','heavySweep','spin'),
      tech('ジャンプ両手叩きつけ',560,[310],.5,'heavyUp','heavyDown','hop')],
    high:tech('天空落とし',485,[285],1,'heavyUp','heavyDown','hop','dive'),
    low:tech('地ならしスイング',370,[210],.7,'heavyUp','low','spin','spin'),
    counter:tech('電光重撃',470,[195],1.8,'heavyUp','heavySweep'),
    shot:'胸部カイザービーム',fx:'shockwave',reach:3.2,stop:1.38,shake:1,
  },
  cross: {
    mid:[tech('ジャブ',220,[90],.45,'guard','jab','step','rush'),
      tech('百裂拳',320,[80,120,160,200],.45,'guard','thrust','step','rush'),
      tech('回転ソバット',320,[170],.6,'guard','tornado','spin','spin'),
      tech('ライジングアッパー',480,[205],.5,'jab','upper','hop','rush',true)],
    high:tech('ライダーキック',390,[195],1,'tuck','dive','flip','dive'),
    low:tech('スライディング足払い',280,[130],.7,'dash','low','slide','spin'),
    counter:tech('カウンターアッパー',380,[125],1.8,'jab','upper','hop','rush',true),
    shot:'胸部カイザービーム',fx:'kick',reach:2.65,stop:.75,shake:.62,
  },
  beam: {
    mid:[tech('せんこう ビーム',280,[125],.4,'guard','aim'),
      tech('ダブル レイ',330,[135,195],.45,'aim','aim'),
      tech('スライド ビーム',370,[190],.5,'dash','aim','slide'),
      tech('レール ブレイカー',565,[310],.65,'guard','thrust')],
    high:tech('そらから ビーム',430,[235],1,'tuck','aim','hop','dive'),
    low:tech('じめんを はしる ビーム',355,[205],.7,'aim','low','slide','spin'),
    counter:tech('はねかえし ビーム',430,[175],1.8,'guard','aim'),
    shot:'レール ビーム',fx:'thrust',reach:5,stop:1.05,shake:.76,
  },
  thunder: {
    mid:[tech('いなずま ぎり',305,[150],.4,'heavyUp','saberDown'),
      tech('でんげき きりあげ',345,[155,218],.45,'saberDown','heavyUp'),
      tech('ぐるぐる らいげき',395,[185,240],.5,'guard','heavySweep','spin'),
      tech('らいめい おとし',570,[300,360],.65,'heavyUp','heavyDown','hop')],
    high:tech('おちる いなずま',480,[255,310],1,'heavyUp','heavyDown','hop','dive'),
    low:tech('はしる いなずま',380,[190,250],.7,'heavyUp','low','spin','spin'),
    counter:tech('かみなり がえし',450,[185,245],1.8,'guard','heavyDown'),
    shot:'いなずま だん',fx:'shockwave',reach:3.5,stop:1.23,shake:.98,
  },
  cannon: {
    mid:[tech('接近ショット',285,[135],.45,'guard','aim'),
      tech('砲身殴り・零距離砲',320,[145,195],.45,'saberUp','aim'),
      tech('バック宙連射',385,[190,240],.6,'tuck','aim','flip'),
      tech('フルバースト',550,[255,315],.5,'aim','thrust')],
    high:tech('空中爆撃',460,[230],1,'tuck','aim','flip','dive'),
    low:tech('足元榴弾',345,[180],.7,'guard','low','slide','spin'),
    counter:tech('電光零距離砲',430,[150],1.8,'guard','aim'),
    shot:'全門砲撃',fx:'blast',reach:3.65,stop:1.15,shake:.91,
  },
};

export function comboMove(style: FightStyle, height: 'high'|'mid'|'low', stage: number): Technique {
  const profile = styles[style];
  if (height === 'mid') return profile.mid[stage];
  const base = profile[height];
  if (stage === 0) return {...base,weight:.65};
  if (stage === 3) return {...base,weight:.8,label:base.label+' フィニッシュ！'};
  const lead = profile.mid[stage];
  return {...lead,keys:[base.keys[0],lead.keys[1],base.keys[2]],root:base.root,move:base.move,weight:stage === 1 ? .25 : .30};
}

export const flightRush = tech('新幹線ジェットタックル',530,[245],1.3,'tuck','dash','slide');
export const drillRush = {...flightRush,label:'ドリルスピン突撃',keys:['guard','thrust','land'] as const,root:'spin' as const};
export const chargeShot = tech('',430,[90],1.4,'aim','aim');
export const clashWin = tech('おしかち！',510,[0],2,'guard','thrust');
export const SUPER_CONTACT = 1500;
export const SUPER_DURATION = 2800;
const superMove = (label: string, wind: PoseName, contact: PoseName, root: Root = 'step') =>
  tech(label,SUPER_DURATION,[SUPER_CONTACT],2.8,wind,contact,root,'weapon',false,SUPER_DURATION);
export const finishers: Record<FightStyle, Technique> = {
  saber:superMove('十文字スラッシュ','saberUp','saberSide'),
  lance:superMove('たつまき つき','guard','thrust','spin'),
  drill:superMove('きょだい ドリル','tuck','thrust','slide'),
  cannon:superMove('ぜんぶ はっしゃ','aim','aim'),
  beam:superMove('いっちょくせん ビーム','guard','aim'),
  cross:superMove('ながれぼし なげ','tuck','dive','flip'),
  hammer:superMove('だいち ドーン','heavyUp','heavyDown','hop'),
  thunder:superMove('かみなり 3れんぱつ','heavyUp','heavySweep','spin'),
};
export const setFinishers = {
  liner:superMove('', 'tuck','saberSide','slide'),
  rising:superMove('', 'tuck','dive','flip'),
  zenith:superMove('', 'aim','thrust','hop'),
  plasma:superMove('', 'guard','aim'),
};
