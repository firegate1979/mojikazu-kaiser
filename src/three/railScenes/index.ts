import type { WorldId } from '../../game/worlds';
import type { RailScene } from '../RailScene';
import { ocean } from '../RailScene';
import { city } from './City';
import { volcano } from './Volcano';
import { snow } from './Snow';
import { space } from './Space';
import { dino } from './Dino';
import { abyss } from './Abyss';
import { toy } from './Toy';
import { desert } from './Desert';

// Old phase-5 slots are part of the save format and still have these indices.
export const railScenes = [city, ocean, volcano, snow, space] as const;
export { dino, abyss, toy, desert };
const byWorld = {city, ocean, volcano, snow, space, dino, abyss, toy, desert} satisfies Record<WorldId,RailScene>;
export const railSceneFor = (id:WorldId):RailScene => byWorld[id];
