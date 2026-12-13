import { cards, isBoss } from '../game/routes';
const monsters = [
  { name: 'モヤモン', body: '#a27be9', belly: '#dfbafb', crest: 'M24 53Q3 43 18 29Q25 9 47 26Q54 7 67 24Q92 11 98 38L103 56Z' },
  { name: 'キラゴン', body: '#4fc8a4', belly: '#c1f7a5', crest: 'M21 54 15 27 36 33 42 11 60 27 76 11 83 33 106 26 100 55Z' },
  { name: 'フワドラ', body: '#ed82a6', belly: '#ffe4a3', crest: 'M25 53Q6 38 16 14Q38 18 45 35H75Q90 10 106 17Q112 41 97 54Z' },
  { name: 'ポコロック', body: '#efac55', belly: '#ffdc95', crest: 'M25 56 17 35 28 17 45 14 61 24 80 12 104 27 100 58Z' },
] as const;

export function Enemy({ variant, miss, purified }: { variant: number; miss: number; purified: boolean }) {
  const { body, belly, crest } = monsters[variant % monsters.length];
  const name = cards[variant][1];
  const boss = isBoss(variant);
  return <svg className="enemy" viewBox="0 0 120 106" role="img" aria-label={name} data-purified={purified || undefined}>
    <g style={{ filter: `hue-rotate(${Math.floor(variant/4)*49}deg)` }}>
    <ellipse cx="60" cy="94" rx="47" ry="8" fill="#100d31" stroke="#b693ff55"/>
    <g className={miss ? 'enemy-tease' : undefined} key={miss} stroke="#271747" strokeWidth="3" strokeLinejoin="round">
      <path d={crest} fill={belly}/>
      <path d="M28 88Q13 85 12 73Q11 64 23 61Q22 29 60 29Q98 29 97 61Q109 64 108 74Q107 86 92 88L93 94H72L69 91H50L46 94H26Z" fill={body}/>
      <path d="M31 68Q61 96 90 68Q85 93 61 92Q36 91 31 68Z" fill={belly} stroke="none"/>
      <ellipse cx="42" cy="54" rx="12" ry="14" fill="#fff5f9"/><ellipse cx="77" cy="54" rx="12" ry="14" fill="#fff5f9"/>
      <ellipse cx="44" cy="55" rx="4" ry="6" fill="#271747"/><ellipse cx="75" cy="55" rx="4" ry="6" fill="#271747"/>
      <path d="M48 70Q60 75 72 70Q65 85 57 81Q51 79 48 70Z" fill="#271747"/>
      <path className="enemy-tongue" d="M56 76Q64 74 69 78V85Q64 94 58 87Z" fill="#ff759e" strokeWidth="2"/>
      <path d="M30 66h5m50 0h5" stroke={belly} strokeWidth="4" strokeLinecap="round"/>
    </g>
    </g>
    {boss && <path d="M39 27L32 6L50 15L60 2L70 15L88 6L81 27Z" fill="#ffd658" stroke="#682743" strokeWidth="3"/>}
    <circle data-anchor="enemy" cx="60" cy="55" r="0"/>
  </svg>;
}
