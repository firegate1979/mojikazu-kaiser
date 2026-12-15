import { ocean } from '../RailScene';
import { city } from './City';
import { volcano } from './Volcano';
import { snow } from './Snow';
import { space } from './Space';

export const railScenes = [city, ocean, volcano, snow, space] as const;

// Journey worlds have stable IDs. Never shift the saved five-theme indices.
export { dino } from './Dino';
