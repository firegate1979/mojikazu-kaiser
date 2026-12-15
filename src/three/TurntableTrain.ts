import type { BlockHouse } from '../learning/spatial';
import type { SpatialBox, Vec } from './SpatialScene';

const directions=[[1,0],[0,1],[-1,0],[0,-1]] as const;
const occupied=(h:BlockHouse,x:number,z:number)=>
  x>=0&&z>=0&&x<h.cols&&z<h.rows&&!!h.stacks[z*h.cols+x]?.length;

// Only the ends of a car consist have rails leading off the disc. Connect
// to a neighbour by position (not by a hidden answer index or by colour).
function railEnds(h:BlockHouse) {
  return h.stacks.flatMap((s,i)=>{
    if(!s.length) return [];
    const col=i%h.cols,row=Math.floor(i/h.cols);
    const joins=directions.filter(([x,z])=>occupied(h,col+x,row+z));
    if(joins.length!==1) return [];
    const [x,z]=joins[0];
    return [{x:col-(h.cols-1)/2,z:row-(h.rows-1)/2,dx:-x,dz:-z}];
  });
}

export function turntableTrain(h:BlockHouse,station:BlockHouse|undefined,lit:boolean):SpatialBox[] {
  const pieces:SpatialBox[]=[];
  const add=(at:Vec,size:Vec,color:string,rotates=true)=>{
    pieces.push({at,size,color,part:rotates?'train':'front',...(rotates?{rotor:true}:{})});
  };
  const radius=(h.cols+.12)/Math.SQRT2;
  // The top marks and central side marks remain exposed above the chassis
  // and below the lit windows. Both projection paths share this geometry.
  h.stacks.forEach((s,i)=>{
    if(!s.length) return;
    const col=i%h.cols,row=Math.floor(i/h.cols),x=col-(h.cols-1)/2,z=row-(h.rows-1)/2;
    add([x,.102,z],[.975,.158,.975],'#172c45');
    for(const [dx,dz] of directions) {
      if(occupied(h,col+dx,row+dz)) continue;
      const shell=(side:number,y:number,w:number,ht:number,tint:string)=>
        add([x+dx*.487+dz*side,y,z+dz*.487+dx*side],[dx?.035:w,ht,dz?.035:w],tint);
      shell(0,.82,.80,.166,'#103758');
      for(const sign of [-1,1]) {
        shell(sign*.19,.83,.28,.105,'#adf8ff');
        shell(sign*.27,.107,.125,.108,'#bed6e5');
      }
    }
  });
  // Live rails rotate with the cars. The counterpart outside the bearing
  // remains fixed to the required track, even when the other bay is loaded.
  for(const fixed of [false,true]) {
    if(fixed&&!station) continue;
    for(const {x,z,dx,dz} of railEnds(fixed?station!:h)) {
      const lateral=x*dz+z*dx;
      const seam=Math.sqrt(Math.max(0,radius**2-lateral**2))-(x*dx+z*dz);
      const from=fixed?seam:0,to=fixed?seam+.52:seam;
      const piece=(p:number,y:number,offset:number,length:number,height:number,width:number,tint:string)=>
        add([x+dx*p+dz*offset,y,z+dz*p+dx*offset],
          [dx?length:width,height,dz?length:width],tint,!fixed);
      const mid=(from+to)/2;
      if(fixed) {
        piece(mid,-.116,0,.54,.188,.79,lit?'#2c997a':'#925635');
        piece(to-.057,.013,0,.114,.069,.805,lit?'#7dffce':'#ffc760');
      }
      for(const side of [-1,1]) piece(mid,.023,side*.23,to-from,.056,.073,fixed?'#fff4b0':'#c5deeb');
    }
  }
  return pieces;
}
