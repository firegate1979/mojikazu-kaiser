import './VitalHeartsV93.css';

/** A continuous amount, not rounded lives: e.g. the last sliver of the
 * first heart stays visible even when one point of armour remains. */
export function VitalHeartsV93({hp,max,label = 'あいての ちから',smoke = true}:{hp:number;max:number;label?:string;smoke?:boolean}) {
  const strength=Math.max(0,Math.min(1,hp/max));
  return <span className="hearts93" role="meter" data-hearts={hp} aria-label={label}
    aria-valuemin={0} aria-valuemax={max} aria-valuenow={hp}>
    {[0,1,2,3,4].map(i=>{
      const fill=Math.max(0,Math.min(1,strength*5-i));
      return <i key={i} data-heart-fill={fill} aria-hidden="true">
        ♥<span style={{width:fill*100+'%'}}>♥</span>
      </i>;
    })}
    {smoke && strength>0 && strength<1 && <em data-smoke="" aria-hidden="true"><b/><b/><b/></em>}
  </span>;
}
