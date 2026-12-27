import * as THREE from 'three';
import { PI, TAU, canvasTex, inst, merged, part } from './core.js';
import { add, std } from './shared.js';

// A daylight miniature town. Everything is knee-high to the two giants, and
// the street between them stays empty.
const walls = ['#fff1dc', '#ffd9b0', '#f7b8a0', '#bfe3f2', '#d8ecc4', '#fff7ee', '#f3cf7a'];
const roofs = ['#e4573f', '#3f7fc4', '#2fa58c', '#c9774a', '#7a68c8'];

export function town(c) {
  const { root, rnd, fx, puffs, reduced } = c;
  const lawn = canvasTex(128, 128, (x, w) => {
    x.fillStyle = '#86bf68'; x.fillRect(0, 0, w, w);
    for (let i = 0; i < 260; i++) { x.fillStyle = i % 2 ? '#7bb55f' : '#93ca74'; x.fillRect(rnd() * w, rnd() * w, 5, 3); }
  }, [44, 44]);
  add(root, new THREE.PlaneGeometry(420, 420), std({ map: lawn, roughness: .95 }), [0, -.03, -40], [-PI / 2, 0, 0]).receiveShadow = true;
  const street = canvasTex(512, 256, (x, w, h) => {
    x.fillStyle = '#e9dcc6'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#727b8c'; x.fillRect(0, h * .09, w, h * .82);
    for (let i = 0; i < 700; i++) { x.fillStyle = i % 2 ? '#6b7485' : '#7a8395'; x.fillRect(rnd() * w, h * .1 + rnd() * h * .8, 4, 2); }
    x.fillStyle = '#ffffff';
    x.fillRect(0, h * .13, w, 4); x.fillRect(0, h * .85, w, 4);
    x.fillStyle = '#ffe08a';
    for (let i = 0; i < 8; i++) x.fillRect(i * 64 + 10, h * .485, 40, 7);
  }, [7, 1]);
  add(root, new THREE.PlaneGeometry(150, 12), std({ map: street, roughness: .88 }), [0, .0, .4], [-PI / 2, 0, 0]).receiveShadow = true;
  const zebra = [];
  for (const x0 of [-13, 13]) for (let i = 0; i < 8; i++) zebra.push({ p: [x0, .012, -3.6 + i * 1.15], s: [2.6, .02, .56] });
  inst(new THREE.BoxGeometry(1, 1, 1), std({ color: '#ffffff', roughness: .8 }), zebra, root).receiveShadow = true;

  const windows = canvasTex(128, 128, (x, w, h) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
    for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 4; xx++) {
      x.fillStyle = (xx + yy) % 3 ? '#5f8fb8' : '#8cc3e0'; x.fillRect(xx * 32 + 7, yy * 32 + 7, 18, 17);
      x.fillStyle = '#d9eef8'; x.fillRect(xx * 32 + 7, yy * 32 + 7, 18, 4);
    }
  });
  const blocks = [], caps = [], houses = [], tops = [], trunks = [], leaves = [], cars = [], cabins = [];
  // Rows of buildings behind the street, rising towards the back.
  for (let row = 0; row < 7; row++) for (let i = -9; i <= 9; i++) {
    const z = -9.4 - row * 6.2 - rnd() * 1.3, x = i * (4.9 + row * .5) + (rnd() - .5) * 1.6;
    if (rnd() < .13) continue;
    const tall = row > 0 && rnd() < .62;
    const color = walls[(rnd() * walls.length) | 0];
    if (tall) {
      const h = 1.8 + rnd() * (1.5 + row * .75), w = 1.7 + rnd() * 1.1, d = 1.8 + rnd();
      blocks.push({ p: [x, h / 2, z], s: [w, h, d], c: color });
      caps.push({ p: [x, h + .06, z], s: [w + .16, .14, d + .16], c: '#ffffff' }, { p: [x + w * .2, h + .3, z], s: [w * .34, .42, d * .34], c: '#c9d4de' });
    } else {
      const h = .85 + rnd() * .45, w = 1.7 + rnd() * .7;
      houses.push({ p: [x, h / 2, z], s: [w, h, 1.7], c: color });
      tops.push({ p: [x, h + .36, z], r: [0, PI / 4, 0], s: [w * .98, .74, 1.72], c: roofs[(rnd() * roofs.length) | 0] });
    }
  }
  for (let i = 0; i < 120; i++) {
    const front = i < 26;
    const x = (rnd() * 2 - 1) * (front ? 26 : 48), z = front ? -7.3 - rnd() * .9 : -9 - rnd() * 48;
    const s = .55 + rnd() * .5;
    trunks.push({ p: [x, s * .3, z], s });
    leaves.push({ p: [x, s * 1.05, z], s: [s * .62, s * .74, s * .62], c: ['#3f9c50', '#57b25a', '#7cc35c', '#ff9fb4'][(rnd() * 4) | 0] });
  }
  for (let i = 0; i < 12; i++) {
    const x = (i % 2 ? 1 : -1) * (9.4 + rnd() * 22), z = i % 3 ? -4.4 : 4.6;
    const color = ['#ef5a4c', '#ffcb3d', '#4c9ff0', '#ffffff', '#55c59a'][i % 5];
    cars.push({ p: [x, .2, z], s: [.95, .24, .46], c: color });
    cabins.push({ p: [x - .04, .4, z], s: [.52, .2, .4], c: '#bfe6fa' });
  }
  const box = () => new THREE.BoxGeometry(1, 1, 1);
  for (const m of [
    inst(box(), std({ color: '#ffffff', map: windows, roughness: .72 }), blocks, root),
    inst(box(), std({ color: '#ffffff', roughness: .72 }), houses, root),
    inst(new THREE.CylinderGeometry(.02, .74, 1, 4), std({ color: '#ffffff', roughness: .7 }), tops, root),
  ]) m.castShadow = m.receiveShadow = false;
  inst(box(), std({ color: '#ffffff', roughness: .8 }), caps, root);
  inst(new THREE.CylinderGeometry(.09, .12, .7, 6), std({ color: '#8a6142', roughness: .9 }), trunks, root);
  inst(new THREE.IcosahedronGeometry(1, 2), std({ color: '#ffffff', roughness: .85 }), leaves, root);
  inst(box(), std({ color: '#ffffff', roughness: .35, metalness: .15 }), cars, root);
  inst(box(), std({ color: '#ffffff', roughness: .2 }), cabins, root);

  // A clock tower and a big wheel make the skyline readable at a glance.
  const mark = [
    part(new THREE.BoxGeometry(2.1, 7.4, 2.1), '#fff3e2', [-15, 3.7, -31]),
    part(new THREE.BoxGeometry(2.5, .4, 2.5), '#e4573f', [-15, 7.4, -31]),
    part(new THREE.CylinderGeometry(.03, 1.75, 2.3, 4), '#e4573f', [-15, 8.7, -31], [0, PI / 4, 0]),
    part(new THREE.CylinderGeometry(.74, .74, .16, 24), '#ffffff', [-15, 6.1, -29.9], [PI / 2, 0, 0]),
    part(new THREE.BoxGeometry(.09, .52, .08), '#33415f', [-15, 6.3, -29.78]),
    part(new THREE.BoxGeometry(.4, .09, .08), '#33415f', [-14.85, 6.1, -29.78]),
    part(new THREE.BoxGeometry(.3, 6.6, .3), '#ffffff', [16.4, 3, -34], [0, 0, .3]),
    part(new THREE.BoxGeometry(.3, 6.6, .3), '#ffffff', [18.6, 3, -34], [0, 0, -.3]),
  ];
  add(root, merged(mark), std({ vertexColors: true, roughness: .7 }));
  const spokes = [part(new THREE.TorusGeometry(4.3, .13, 8, 48), '#ffffff'), part(new THREE.TorusGeometry(3.7, .08, 8, 48), '#ff8f6b')];
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    spokes.push(part(new THREE.BoxGeometry(.08, 4.3, .08), '#ffffff', [Math.sin(a) * 2.15, Math.cos(a) * 2.15, 0], [0, 0, -a]),
      part(new THREE.SphereGeometry(.46, 12, 10), roofs[i % 5], [Math.sin(a) * 4.3, Math.cos(a) * 4.3, 0]));
  }
  const wheel = add(root, merged(spokes), std({ vertexColors: true, roughness: .55 }), [17.5, 6.2, -34]);

  // Layered hills and soft clouds.
  const hills = [];
  for (let i = 0; i < 26; i++) {
    const back = i % 2, x = (i - 12.5) * 11 + rnd() * 5, r = 13 + rnd() * 10 + back * 8;
    hills.push({ p: [x, -r * .32, back ? -112 : -84], s: [r, r * (back ? .95 : .62), 8], c: back ? '#8fb6d4' : '#79b487' });
  }
  inst(new THREE.IcosahedronGeometry(1, 3), std({ color: '#ffffff', roughness: 1 }), hills, root);
  const clouds = [];
  for (let i = 0; i < 13; i++) {
    const x = (i - 6) * 22 + rnd() * 9, y = 25 + rnd() * 30, s = 3.2 + rnd() * 3;
    for (let k = 0; k < 5; k++) clouds.push({ p: [x + (k - 2) * s * .95, y + (k % 2) * s * .4, -150 - rnd() * 12], s: [s * (1.35 - Math.abs(k - 2) * .24), s * (.86 - Math.abs(k - 2) * .16), s * .7] });
  }
  const sky = inst(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#dcecff', emissiveIntensity: .3, roughness: 1, fog: false }), clouds, root);
  return {
    update(t) {
      wheel.rotation.z = reduced ? .2 : t * .16;
      sky.position.x = reduced ? 0 : Math.sin(t * .03) * 9;
    },
    impact(p, power, kind) {
      fx.emit(p, (44 * power) | 0, ['#ffd98a', '#ffffff', '#ffb24d'], { speed: 7 * power, up: 2, grav: 8, life: .6 });
      puffs.emit(p, (18 * power) | 0, ['#efe3cf', '#d9ccb8', '#fff7ea'], { ring: true, speed: 6 * power, size: 1.1 + power * .4, life: 1.1, alpha: .7 });
      return kind === 'fall' ? 'ドッシーーン！' : 'ズシン！';
    },
    wake(p) { puffs.emit(p, 2, ['#efe3cf', '#ffffff'], { speed: 2, size: .7, life: .6 }); },
  };
}
