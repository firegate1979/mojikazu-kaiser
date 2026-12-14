import { useLayoutEffect, useRef } from 'react';
import { loadoutKey, type Robot } from '../game/parts';
import { awakenedSet } from '../game/sets';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { disposeTree } from './geometry';

// One drawing surface for the entire app. Only the scene belongs to the screen.
// Reparenting also avoids a synthetic context loss on every scene change.
let rendererCache: THREE.WebGLRenderer | undefined;
let surface: HTMLCanvasElement | undefined;
let active: (() => void) | undefined;
const dirty = new WeakSet<HTMLCanvasElement>();

export function useSurface(className: string, robot: Robot, stars: number) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const id = loadoutKey(robot);
  useLayoutEffect(() => {
    const element = surface ??= document.createElement('canvas');
    for (const name of Object.keys(element.dataset)) delete element.dataset[name];
    element.className = className;
    element.setAttribute('role', 'img');
    element.setAttribute('aria-label', 'カスタムしたカイザーロボ');
    host.current!.appendChild(element);
    canvas.current = element;
    return () => { element.remove(); };
  }, [className]);
  useLayoutEffect(() => {
    const el = canvas.current!;
    el.dataset.stars = String(stars);
    el.dataset.emblem = robot.emblem;
    const series = awakenedSet(robot);
    if (series) el.dataset.awakened = series.id;
    else delete el.dataset.awakened;
    dirty.add(el);
  }, [id, stars]);
  return { host, canvas, id };
}

type Frame = (time: number, dt: number) => void;
export type Stage = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  key: THREE.DirectionalLight;
  pink: THREE.PointLight;
  cleanup: (fn: () => void) => void;
};
export function mount(canvas: HTMLCanvasElement, fail: () => void, setup: (stage: Stage) => Frame, mode: 'stage' | 'movie' | 'home' = 'stage', reduced = false) {
  active?.();
  active = dispose;
  dirty.add(canvas);
  const light = mode === 'home';
  let frame = 0,
    stopped = false;
  const cleanups: (() => void)[] = [];
  const cleanup = (fn: () => void) => {
    cleanups.unshift(fn);
  };
  function dispose() {
    if (stopped) return;
    stopped = true;
    if (active === dispose) active = undefined;
    cancelAnimationFrame(frame);
    canvas.removeEventListener('webglcontextlost', lost);
    for (const fn of cleanups) {
      try {
        fn();
      } catch {
        /* context already gone */
      }
    }
  }
  function lost() {
    dispose();
    if (rendererCache?.getContext().isContextLost()) {
      rendererCache.dispose();
      rendererCache = undefined;
      surface = undefined;
    }
    fail();
  }
  canvas.addEventListener('webglcontextlost', lost);
  try {
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
    if (!context || context.isContextLost()) {
      lost();
      return dispose;
    }
    const basic = light || reduced || !context.getExtension('EXT_color_buffer_float');
    const renderer = rendererCache ??= new THREE.WebGLRenderer({ canvas, context, alpha: true });
    cleanup(() => {
      renderer.renderLists.dispose();
      renderer.setRenderTarget(null);
      renderer.setClearColor(0, 0);
      renderer.setSize(1, 1, false);
      canvas.dataset.released = Object.values(renderer.info.memory).join(',');
    });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, reduced ? 1 : light ? 1.5 : mode === 'movie' ? 1.25 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.info.autoReset = false;
    renderer.shadowMap.enabled = !basic && mode === 'stage';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    cleanup(() => disposeTree(scene));
    if (!basic) {
      scene.fog = new THREE.FogExp2('#0a1233', 0.011);
      const pmrem = new THREE.PMREMGenerator(renderer);

      const room = new RoomEnvironment();
      const env = (() => {
        try {
          return pmrem.fromScene(room, 0.04);
        } finally {
          room.dispose();
          pmrem.dispose();
        }
      })();
      scene.environment = env.texture;
      cleanup(() => env.dispose());
      scene.environmentIntensity = 0.55;
    }
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 600);
    camera.position.set(2, 4, 12);
    const composer = basic ? null : new EffectComposer(renderer);
    if (composer) {
      cleanup(() => {
        composer.passes.forEach((p) => p.dispose());
        composer.dispose();
      });
      composer.addPass(new RenderPass(scene, camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.28, 1.85);
      cleanup(() => bloom.materialHighPassFilter.dispose());
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
    }
    // ライト
    scene.add(new THREE.HemisphereLight('#9fc6ff', '#2a1440', basic ? 2.2 : 0.55));
    const key = new THREE.DirectionalLight('#fff4e6', 2.2);
    key.castShadow = renderer.shadowMap.enabled;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 });
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight('#5fb8ff', 1.8);
    rim.position.set(-8, 6, -14);
    scene.add(rim);
    const pink = new THREE.PointLight('#ff4fd8', 30, 30, 2);
    if (!light) scene.add(pink);
    cleanup(() => key.shadow.dispose());
    key.position.set(5, 9, -5);
    pink.position.set(-6, 4, 4);
    const draw = setup({ scene, camera, key, pink, cleanup });
    let quality = 3,
      frames = 0,
      slow = 0;
    function resize() {
      if (stopped) return;
      const w = Math.max(1, canvas.clientWidth),
        h = Math.max(1, canvas.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      dirty.add(canvas);
      renderer.setSize(w, h, false);
      composer?.setPixelRatio(renderer.getPixelRatio());
      composer?.setSize(w, h);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    cleanup(() => observer.disconnect());
    resize();
    let visible = true;
    if (light && typeof IntersectionObserver !== 'undefined') {
      const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
      visibility.observe(canvas);
      cleanup(() => visibility.disconnect());
    }
    let prev = performance.now(),
      sample = prev;
    function tick(now: number) {
      if (stopped) return;
      if (!dirty.has(canvas) && (document.hidden || (light && (!visible || now - prev < 1000 / 30 - 0.5)))) {
        frame = requestAnimationFrame(tick);
        return;
      }
      try {
        const dt = Math.max(0.001, Math.min(0.1, (now - prev) / 1000));
        prev = now;
        dirty.delete(canvas);
        draw(now / 1000, dt);
        renderer.info.reset();
        if (composer && quality > 0) composer.render();
        else renderer.render(scene, camera);
        const rig = scene.getObjectByName('robot');
        if (rig && canvas.dataset.loadout !== rig.userData.loadout) canvas.dataset.loadout = rig.userData.loadout;
        const { geometries, textures } = renderer.info.memory;
        const memory = geometries + ',' + textures;
        if (canvas.dataset.memory !== memory) canvas.dataset.memory = memory;
        frames++;
        if (!light && now - sample > 1000) {
          const fps = (frames * 1000) / (now - sample);
          sample = now;
          frames = 0;
          slow = fps < 42 ? slow + 1 : 0;
          if (slow >= 2 && quality) {
            slow = 0;
            quality--;
            if (quality === 2) {
              renderer.setPixelRatio(Math.min(1, renderer.getPixelRatio() * 0.75));
              resize();
            }
            if (quality === 1) {
              renderer.shadowMap.enabled = false;
              key.castShadow = false;
            }
            if (!quality) {
              renderer.setPixelRatio(0.8);
              resize();
            }
          }
        }
        frame = requestAnimationFrame(tick);
      } catch {
        lost();
      }
    }
    frame = requestAnimationFrame(tick);
  } catch {
    lost();
  }
  return dispose;
}
