import { cardName } from './labels';
import { isBoss } from '../game/routes';
import { EL, kaijuFor, type Rig } from '../game/kaiju';

const outline: Record<Rig, string> = {
  biped: 'M20 90Q6 77 27 61L24 24L43 32Q60 20 77 32L96 24L93 61Q114 77 100 90L82 82L84 97H64L60 88L56 97H36L38 82Z',
  quad: 'M8 91Q4 58 25 49Q32 18 60 25Q88 18 95 49Q116 58 112 91H92L87 82H33L28 91Z',
  wyvern:
    'M42 50Q30 22 3 16L10 66L21 53L26 78L39 64L35 92L56 82L60 95L64 82L85 92L81 64L94 78L99 53L110 66L117 16Q90 22 78 50Z',
  cosmic: 'M37 46Q60 12 83 46L93 59L104 46L111 70L94 83L79 72L60 97L41 72L26 83L9 70L16 46L27 59Z',
  mecha: 'M9 44H38V26H82V44H111V69H104V83H86V69H80V97H65L60 81L55 97H40V69H34V83H16V69H9Z',
};
export function Enemy({ variant: id, bossId, partBreakBits = 0 }: {
  variant: number; bossId?: number; partBreakBits?: number;
}) {
  const mask = bossId ? partBreakBits & 7 : 0;
  const remaining = [1,2,4].filter(bit=>!(mask & bit)).length;
  const { rig, element } = kaijuFor(id);
  const c = EL[element],
    dark = id === 32;
  return (
    <svg className="enemy" viewBox="0 0 120 106" role="img"
      data-boss-id={bossId} data-armor-bits={bossId ? mask : undefined}
      aria-label={bossId ? cardName(id) + ' よろい あと ' + remaining + 'こ' : cardName(id)}>
      {bossId && !(mask & 4) && <g data-armor-plate="4" fill="#974bbc" stroke="#ffca51" strokeWidth="3">
        <path d="M48 43L15 4L36 12L62 37L84 12L105 4L72 43Z"/>
        <path d="M22 10L34 14L37 24ZM98 10L86 14L83 24Z" fill="#a6fff2" stroke="none"/>
      </g>}
      <ellipse cx="60" cy="96" rx="46" ry="6" fill="#040b29" />
      <g stroke="#1a1034" strokeWidth="3" strokeLinejoin="round" fill={dark ? '#12132c' : c.skin}>
        {dark && <path d="M60 70L3 7L14 51L2 38L23 85H97L118 38L106 51L117 7Z" stroke="#ff1957" />}
        <path d={outline[rig]} />
        {rig === 'cosmic' && id !== 24 && (
          <ellipse
            cx="60"
            cy="63"
            rx="56"
            ry="14"
            fill="none"
            stroke={c.horn}
            strokeWidth="5"
            transform="rotate(-16 60 63)"
          />
        )}
        {rig === 'quad' &&
          [0, 1, 2, 3, 4].map((i) => (
            <circle key={i} cx={22 + i * 19} cy={39 + Math.abs(i - 2) * 6} r="13" fill={i % 2 ? c.plate : c.glow2} />
          ))}
        {id === 6 && [15, 30, 90, 105].map((x) => <circle key={x} cx={x} cy="39" r="13" fill={c.belly} />)}
        {[4, 9, 14, 19, 20, 21, 25].includes(id) && (
          <path d="M36 46L24 8L50 31L60 10L70 31L96 8L84 46Z" fill={c.glow} />
        )}
        {id === 24 && <path d="M60 3L69 19L90 22L76 35L79 53L60 44L41 53L44 35L30 22L51 19Z" fill={c.horn} />}
        {rig === 'mecha' ? (
          <>
            <path d="M37 39H83L76 54H44Z" fill="#080820" />
            {dark ? (
              <path d="M40 42L60 47L80 42" stroke="#ff1654" strokeWidth="6" />
            ) : (
              <circle cx="60" cy="47" r="8" fill={c.eye} />
            )}
            {id === 15 && (
              <path d="M11 88V74Q21 60 31 74V88M89 88V74Q99 60 109 74V88" fill="none" stroke={c.glow} strokeWidth="8" />
            )}
          </>
        ) : (
          <>
            <ellipse cx="60" cy="59" rx="31" ry="25" />
            {[47, 73].map((x) => (
              <g key={x}>
                <ellipse cx={x} cy="54" rx="9" ry="11" fill="white" />
                <circle cx={x} cy="55" r="5" fill={c.eye} />
              </g>
            ))}
            <path d="M50 68Q60 78 70 68" fill={c.belly} />
          </>
        )}
        <path d="M60 71L69 79L60 88L51 79Z" fill={c.glow2} />
        {isBoss(id) && !dark && <path d="M40 31L32 8L50 18L60 3L70 18L88 8L80 31Z" fill="#ffda55" />}
      </g>
      {bossId && <g stroke="#ffca51" strokeLinejoin="round" strokeWidth="3">
        {!(mask & 1) && <g data-armor-plate="1">
          <path fill="#1261a8" d="M83 56L99 50L115 56L112 78L99 89L86 78Z"/>
          <path d="M90 61L99 67L108 61M90 70L99 76L108 70" stroke="#a6fff2" fill="none"/>
        </g>}
        {!(mask & 2) && <g data-armor-plate="2">
          <path d="M7 58L2 31L16 42L20 18L28 39L36 32L34 60Z" fill="#5b39c8"/>
          <path d="M20 28L26 45L20 53L14 46Z" fill="#a6fff2" stroke="none"/>
        </g>}
        {[[1,99,65],[2,22,52],[4,77,35]].map(([bit,x,y])=>
          (mask & bit) !== 0 && <circle key={bit} data-armor-socket={bit} cx={x} cy={y} r="5"
            fill="#182841" stroke="#a6fff2" strokeWidth="2"/>)}
      </g>}
    </svg>
  );
}
