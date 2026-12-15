import { pilotSaveKey } from '../src/game/pilotProfiles';

// Preserve every historical scenario as a fixture in the default pilot slot.
// New profile-isolation tests set the requested slots independently.
export const saveKey = pilotSaveKey('ao');
