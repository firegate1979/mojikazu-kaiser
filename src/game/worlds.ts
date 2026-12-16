import type { JourneyRide } from './journeyV1';
import { stageForSugoroku, type Arena } from './stages';

// Published route version 1. These are stable IDs, not legacy scene indexes,
// stations, arena names or difficulty levels. Never reorder a published route:
// a later route can insert stops by migrating earned IDs, after any pinned
// ride, receipt and gate have finished on their original route version.
export const legacyWorldOrder = ['ocean', 'dino', 'volcano', 'city', 'snow', 'space'] as const;
export const v95WorldOrder = ['ocean', 'dino', 'volcano', 'abyss', 'toy', 'city', 'desert', 'snow', 'space'] as const;
export const worldOrder = ['ocean','dino','volcano','abyss','toy','city','desert','snow','skyrail','space','moon'] as const;
export type WorldId = typeof worldOrder[number];
export const isWorld = (id: unknown): id is WorldId => worldOrder.some(world => world === id);

type World = { name: string; icon: string; theme: 0|1|2|3|4; arena: Arena; enemy: number };
export const worlds = {
  ocean:   { name:'うみべと おおはし',  icon:'🌊', theme:1, arena:'ocean',   enemy:8 },
  dino:    { name:'きょうりゅうの もり', icon:'🦕', theme:1, arena:'dino',    enemy:9 },
  volcano: { name:'かざんと ダム',     icon:'🌋', theme:2, arena:'volcano', enemy:19 },
  abyss: { name:'しんかいトンネル', icon:'🐠', theme:1, arena:'abyss', enemy:8 },
  toy: { name:'おもちゃこうじょう', icon:'🎪', theme:0, arena:'toy', enemy:15 },
  desert: { name:'さばくのピラミッド', icon:'🏜️', theme:2, arena:'desert', enemy:18 },
  city:    { name:'さくらまち',        icon:'🌸', theme:0, arena:'city',    enemy:14 },
  snow:    { name:'ゆきやまと オーロラ', icon:'❄️', theme:3, arena:'glacier', enemy:4 },
  skyrail: { name:'くものうえのてっきょう', icon:'☁️', theme:3, arena:'skyrail', enemy:6 },
  moon: { name:'つきのきち', icon:'🌕', theme:4, arena:'moon', enemy:24 },
  space:   { name:'ほしの わっか',     icon:'🪐', theme:4, arena:'galaxy',  enemy:23 },
} as const satisfies Record<WorldId, World>;

type TripVisual = { journeyRide?: JourneyRide; theme: number; atDistance: number };
const legacyThemes: readonly WorldId[] = ['city', 'ocean', 'volcano', 'snow', 'space'];

// Use the *ride*, never the currently unlocked destination. In particular
// theme 1 is retained for backward compatibility, not a new dinosaur ID.
export function worldFor(trip: Pick<TripVisual, 'journeyRide'|'theme'>): WorldId {
  return trip.journeyRide?.worldId ?? legacyThemes[trip.theme] ?? 'city';
}
export function arenaFor(trip: TripVisual): Arena {
  return trip.journeyRide ? worlds[trip.journeyRide.worldId].arena
    : stageForSugoroku(trip.theme, trip.atDistance);
}
