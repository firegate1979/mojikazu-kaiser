import { sky } from './sky.js';
import { ocean } from './ocean.js';
import { dino } from './dino.js';
import { abyss } from './abyss.js';
import { toy } from './toy.js';
import { desert } from './desert.js';
import { skyrail } from './skyrail.js';
import { moon } from './moon.js';
import { city } from './city.js';
import { volcano } from './volcano.js';
import { glacier } from './glacier.js';
import { canyon } from './canyon.js';
import { galaxy } from './galaxy.js';
import { town } from './town.js';

export const STAGES = {
  sky: {
    alt: 3.2, bob: 0.28, build: sky,
    rail: ['#ff4d4d', '#ffa13d', '#ffe14d', '#4dff88', '#4dc3ff', '#a46bff'], railArc: 3.5,
    sky: { top: '#1556cc', hor: '#9fd2ff', bot: '#78a8e2', sun: [0.5, 0.42, -0.75], sunCol: '#fff3d6', sunSize: 0.0016, glow: 0.25, glowCol: '#ffffff' },
    fog: ['#a9d6ff', 0.0012], hemi: ['#cfe8ff', '#7d9fd0', 1.0], key: ['#fff1dc', 2.6], rim: ['#9fd8ff', 1.4], accent: ['#ffffff', 0], exposure: 1.0, bloom: [0.32, 0.35, 1.5], env: 0.7, shadow: false,
  },
  ocean: {
    alt: 0, bob: 0, build: ocean,
    rail: ['#bff8ff', '#2fd9ff', '#ffffff', '#2fd9ff', '#bff8ff'], railArc: 0.6,
    sky: { top: '#2a7ff0', hor: '#d6f0ff', bot: '#9fd3ef', sun: [-0.35, 0.33, -0.88], sunCol: '#fff4dc', sunSize: 0.0016, glow: 0.2, glowCol: '#ffffff' },
    fog: ['#b5dcff', 0.0012], hemi: ['#cdeaff', '#2e7fa8', 1.0], key: ['#fff4e2', 2.5], rim: ['#9fe8ff', 1.3], accent: ['#7fe8ff', 0], exposure: 0.92, bloom: [0.32, 0.3, 1.6], env: 0.7, shadow: false,
  },
  dino: {
    alt: 0, bob: 0, build: dino,
    rail: ['#ffcf56', '#9bff8f', '#befff2', '#9bff8f', '#ffcf56'], railArc: 0.45,
    sky: { top: '#1d93d6', hor: '#cefffa', bot: '#a1d4af', sun: [-0.52, 0.64, -0.57], sunCol: '#fff2bc', sunSize: 0.0014, glow: 0.19, glowCol: '#fcf9cb' },
    fog: ['#bde8d4', 0.012], hemi: ['#e6fffc', '#869859', 1.13], key: ['#fff1bf', 2.55], rim: ['#acfdff', 1.55], accent: ['#fff291', 8], exposure: 0.95, bloom: [0.26, 0.35, 1.5], env: 0.63, shadow: true,
  },
  abyss: {
    alt:0, bob:0, build:abyss,
    rail:['#aaffff','#35dfea','#eee9ff','#75fff5'], railArc:.58,
    sky:{top:'#21bac8',hor:'#0b507b',bot:'#062448',sun:[.3,.72,-.65],sunCol:'#bbfff2',sunSize:.0012,glow:.3,glowCol:'#5cedfa'},
    fog:['#106281',.012],hemi:['#b9fbff','#3672a3',1.2],key:['#edffff',2.25],rim:['#4de5fa',1.75],accent:['#56ecd8',10],exposure:1,bloom:[.26,.35,1.55],env:.51,shadow:true,
  },
  toy: {
    alt:0,bob:0,build:toy,
    rail:['#f46381','#ffcf4a','#52e1dc','#8093ff'], railArc:.52,
    sky:{top:'#70c7f5',hor:'#fff4cb',bot:'#f7aebb',sun:[-.43,.62,-.67],sunCol:'#fff4cf',sunSize:.003,glow:.23,glowCol:'#ffedbb'},
    fog:['#f5d7cb',.009],hemi:['#fff4ce','#7593c1',1.16],key:['#fff0da',2.45],rim:['#9dfaff',1.7],accent:['#ff9c65',11],exposure:.94,bloom:[.23,.35,1.55],env:.61,shadow:true,
  },
  desert: {
    alt:0,bob:0,build:desert,
    rail:['#ffe79e','#ffb453','#fff3c1'], railArc:.5,
    sky:{top:'#44a9dd',hor:'#ffe8af',bot:'#c28b5d',sun:[-.55,.59,-.68],sunCol:'#fff7cd',sunSize:.006,glow:.33,glowCol:'#ffc272'},
    fog:['#ebbe85',.009],hemi:['#fff2c6','#ad7848',1.08],key:['#fff1c9',2.5],rim:['#7eecf2',1.42],accent:['#ffcc75',10],exposure:.94,bloom:[.22,.35,1.65],env:.52,shadow:true,
  },
  skyrail: {
    alt:0,bob:0,build:skyrail,
    rail:['#fd9f80','#ffeaaa','#77eaf7','#d7efff'],railArc:.6,
    sky:{top:'#2989da',hor:'#e3f8ff',bot:'#adcbeb',sun:[-.53,.57,-.64],sunCol:'#fff3cf',sunSize:.002,glow:.22,glowCol:'#fff9de'},
    fog:['#bbdfef',.003],hemi:['#e4f9ff','#8298be',1.1],key:['#fff1d6',2.35],rim:['#a4efff',1.5],accent:['#fff0a0',8],exposure:.97,bloom:[.28,.35,1.52],env:.6,shadow:true,
  },
  moon: {
    alt:0,bob:0,build:moon,
    rail:['#bafff7','#75cbff','#e9e6ff','#86feff'],railArc:.7,
    sky:{top:'#0b1237',hor:'#24386d',bot:'#090c28',sun:[-.48,.47,-.74],sunCol:'#e9f4ff',sunSize:.0011,glow:.13,glowCol:'#6dc5fe',stars:1.15},
    fog:['#152556',.002],hemi:['#d2e8ff','#667296',1.03],key:['#fff5df',2.34],rim:['#78daff',1.65],accent:['#79edff',10],exposure:.93,bloom:[.32,.36,1.5],env:.57,shadow:true,
  },
  city: {
    alt: 0, bob: 0, build: city,
    rail: ['#39e2ff', '#ffffff', '#39e2ff'], railArc: 0.4,
    sky: { top: '#02040f', hor: '#16205a', bot: '#05081a', sun: [-0.4, 0.45, -0.8], sunCol: '#cfe2ff', sunSize: 0.0009, glow: 0.55, glowCol: '#8a1f7a', stars: 1 },
    fog: ['#0a1233', 0.009], hemi: ['#9fc6ff', '#2a1440', 0.55], key: ['#fff4e6', 2.0], rim: ['#5fb8ff', 1.8], accent: ['#ff4fd8', 30], exposure: 0.95, bloom: [0.5, 0.3, 1.25], env: 0.55, shadow: true,
  },
  volcano: {
    alt: 0, bob: 0, build: volcano,
    rail: ['#ffd34d', '#ff6a1f', '#ffd34d'], railArc: 0.6,
    sky: { top: '#140404', hor: '#a8320f', bot: '#2a0804', sun: [-0.37, 0.15, -0.92], sunCol: '#ff7a2a', sunSize: 0.0005, glow: 0.9, glowCol: '#ff4a10' },
    fog: ['#3a0e06', 0.0032], hemi: ['#ff9a6a', '#ff4a10', 0.5], key: ['#ffb070', 2.2], rim: ['#ff3a10', 3.0], accent: ['#ff6a1f', 36], exposure: 0.85, bloom: [0.45, 0.4, 1.5], env: 0.4, shadow: true,
  },
  glacier: {
    alt: 0, bob: 0, build: glacier,
    rail: ['#e6fbff', '#7fe8ff', '#e6fbff'], railArc: 0.6,
    sky: { top: '#020818', hor: '#163a6e', bot: '#0a1a38', sun: [0.55, 0.5, -0.65], sunCol: '#dceaff', sunSize: 0.0011, glow: 0.3, glowCol: '#2a8a9a', stars: 1, aurora: 1 },
    fog: ['#0d2148', 0.0045], hemi: ['#8fc0ff', '#9fd0ff', 0.45], key: ['#dceaff', 1.5], rim: ['#5dffb8', 2.0], accent: ['#5dffb8', 16], exposure: 0.85, bloom: [0.45, 0.35, 1.5], env: 0.45, shadow: false,
  },
  canyon: {
    alt: 0, bob: 0, build: canyon,
    rail: ['#ffe08a', '#ffb12b', '#ffe08a'], railArc: 0.6,
    sky: { top: '#2c2160', hor: '#ff8a3d', bot: '#7a3a2a', sun: [-0.2, 0.1, -1], sunCol: '#ffcf7a', sunSize: 0.004, glow: 0.8, glowCol: '#ff6a2a' },
    fog: ['#e8925a', 0.0035], hemi: ['#ffb27a', '#5a2a3a', 0.6], key: ['#ffc47a', 3.0], rim: ['#ffd27a', 3.2], accent: ['#ffb12b', 18], exposure: 1.0, bloom: [0.42, 0.4, 1.35], env: 0.5, shadow: true,
  },
  galaxy: {
    alt: 0.55, bob: 0.22, build: galaxy,
    rail: ['#ff4fd8', '#7af7ff', '#ff4fd8'], railArc: 1.2,
    sky: { top: '#000004', hor: '#05031a', bot: '#000004', sun: [0.75, 0.32, -0.55], sunCol: '#ffffff', sunSize: 0.0012, glow: 0, stars: 1.2, nebula: 1 },
    fog: ['#000000', 0], hemi: ['#8f9fff', '#2a1a4a', 0.55], key: ['#ffffff', 2.6], rim: ['#b98bff', 2.2], accent: ['#b98bff', 26], exposure: 0.95, bloom: [0.5, 0.35, 1.3], env: 0.45, shadow: true,
  },
};

const orbit = STAGES.galaxy;
const dark = {
  ...orbit, rail: ['#ff0535','#b23aff','#ff0535'],
  sky: {...orbit.sky, hor:'#34072c', nebula:1.6, sunCol:'#ff6a86'},
  hemi:['#ba87fd','#30041b',0.65], accent:['#ff0038',45], rim:['#ff1044',3],
};
// Only the giant's battle uses this set. It is not an Arena, so it can never be
// stored in a save or appear in the stage picker.
const miniature = {
  alt: 0, bob: 0, build: town,
  rail: ['#ffffff', '#ffc24a', '#ffffff'], railArc: .5,
  sky: { top: '#0f62d8', hor: '#8fd0ff', bot: '#a9cf9c', sun: [-0.5, 0.72, 0.62], sunCol: '#fff4dc', sunSize: 0.0016, glow: 0.16, glowCol: '#ffcf9a' },
  fog: ['#b9dcf5', 0.0034], hemi: ['#e4f2ff', '#a89878', 0.62], key: ['#fff0d8', 2.5], rim: ['#8fdcff', 2.0], accent: ['#ffffff', 0], exposure: 0.88, bloom: [0.24, 0.32, 1.7], env: 0.5, shadow: true,
};
export const themes = {...STAGES, 'dark-orbit': dark, town: miniature};
