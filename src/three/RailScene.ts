import { Vector3, type Group } from 'three';
import type { Branch } from '../game/sugoroku';
import type { RailRoute } from './RailRoute';
import { railPoint, railPose, railTangent, railDistance, buildRailOceanTrack } from './RailOceanTrack';
import { buildRailOceanScenery } from './RailOceanScenery';

/** Mutable frame supplied by the shared rail surface; scenery only reads it.
 * The position follows the rendered train between stops, not an extra timer. */
export type RailMotion = {
  position: Readonly<Vector3>; along:number; branch:Branch|null; moving:boolean; reduced:boolean; question:boolean;
};
export type RailScene = {
  route: RailRoute;
  /** Separate only the bore shell for a stopped v2 train's cutaway view. */
  scenery: (root:Group, roof?:Group) => (time:number, motion?:Readonly<RailMotion>) => void;
  background:string;
  title:string;
  startLabel:string;
  endLabel:string;
  landmarks?: (pos:number) => Vector3[];
  enemy?: (pos:number, branch:Branch|null) => Vector3;
};
export const ocean: RailScene = {
  route:{ point:railPoint, tangent:railTangent, pose:railPose, distance:railDistance, build:buildRailOceanTrack, gauge:1.20 },
  scenery:buildRailOceanScenery,
  background:'#86c4da',title:'うみべと おおはし',startLabel:'みなとえき',endLabel:'とうだいきちえき',
  landmarks(pos) {
    const points: Vector3[]=[];
    if(pos>=2 && pos<=4) points.push(new Vector3(1,5.85,14),new Vector3(8,5.85,14));
    if(pos>=14 && pos<=16) points.push(new Vector3(-11,6.1,-13.7));
    if(pos>=16) points.push(new Vector3(7.5,6.7,-16.2));
    return points;
  },
  enemy(pos, branch) {
    return railPoint(pos,branch).addScaledVector(railTangent(pos,branch).setY(0).normalize(),
      pos===14 ? -3.65 : pos===4 ? -2.65 : 3.65);
  },
};
