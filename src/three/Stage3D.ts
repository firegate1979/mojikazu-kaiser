import type { Arena } from '../game/stages';
import { themes } from './stages/themes.js';
import { software3D } from './Software3D';
import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { visualKey, type Robot } from '../game/parts';
import { awakenedSet } from '../game/sets';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { disposeTree } from './geometry';
import { missionViewport } from './MissionViewport';

// One drawing surface for the entire app. Only the scene belongs to the screen.
// Reparenting also avoids a synthetic context loss on every scene change.
let rendererCache: THREE.WebGLRenderer | undefined;
let surface: HTMLCanvasElement | undefined;
let active: (() => void) | undefined;
const dirty = new WeakSet<HTMLCanvasElement>();
const softwareSurfaces = new WeakSet<HTMLCanvasElement>();

export const Recovery = createContext({ attempt: 0, retry: () => {} });

export function useSurface(className: string, robot: Robot, stars: number) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const id = visualKey(robot);
  const recovery = useContext(Recovery);
  useLayoutEffect(() => {
    const element = surface ??= document.createElement('canvas');
    for (const name of Object.keys(element.dataset)) delete element.dataset[name];
    element.className = className;
    element.dataset.sharedWebgl = '';
    element.setAttribute('role', 'img');
    element.setAttribute('aria-label', 'カスタムしたカイザーロボ');
    host.current!.appendChild(element);
    canvas.current = element;
    const owner = host.current;
    return () => { if (element.parentNode === owner) element.remove(); };
  }, [className]);
  useLayoutEffect(() => {
    const el = canvas.current!;
    el.dataset.stars = String(stars);
    // Report only completed frames below, not a pending wardrobe change.
    delete el.dataset.visualKey;
    el.dataset.emblem = robot.emblem;
    el.dataset.color = String(robot.color);
    const series = awakenedSet(robot);
    if (series) el.dataset.awakened = series.id;
    else delete el.dataset.awakened;
    dirty.add(el);
  }, [id, stars]);
  return { host, canvas, id, recovery };
}

type Frame = (time: number, dt: number) => void;
export type Stage = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  key: THREE.DirectionalLight;
  pink: THREE.PointLight;
  cleanup: (fn: () => void) => void;
};
type DirectSurface = { camera: THREE.OrthographicCamera; onReady: () => void; onFallback: () => void;
  split?: { art:HTMLElement; header:()=>HTMLElement|null; setup:(stage:Stage)=>Frame };
};

export function mount(canvas: HTMLCanvasElement, recovery: React.ContextType<typeof Recovery>, setup: (stage: Stage) => Frame,
  mode: 'stage' | 'movie' | 'home' | 'duel' | 'rail' | 'gacha' = 'stage', reduced = false, arena?: Arena, direct?: DirectSurface, night=false) {
  active?.();
  active = dispose;
  dirty.add(canvas);
  const theme = arena && themes[arena];
  if (arena) canvas.dataset.arena = arena;
  const light = mode === 'home' || mode === 'duel';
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
  function retry(error?: unknown) {
    if (stopped) return;
    if (error) console.warn('3D renderer restart', error);
    dispose();
    if (surface === canvas) {
      const previous = rendererCache;
      rendererCache = undefined;
      surface = undefined;
      // A shader restart can abandon an otherwise live context. Never
      // leave that GPU active while a replacement surface is acquired.
      try { previous?.dispose(); } catch { /* lost GPU */ }
      try {
        if (previous && !previous.getContext().isContextLost()) previous.forceContextLoss();
      } catch { /* driver does not support explicit release */ }
    }
    if (direct) direct.onFallback();
    else recovery.retry();
  }
  function lost(event: Event) {
    event.preventDefault();
    retry();
  }
  canvas.addEventListener('webglcontextlost', lost);
  try {
    const { attempt } = recovery;
    function acquire() {
      if (attempt >= 2 || softwareSurfaces.has(canvas)) return null;
      if (rendererCache) return rendererCache.getContext() as WebGL2RenderingContext;
      if (!attempt) {
        const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
        if (gl) return gl;
      }
      return canvas.getContext('webgl2', { alpha: true, antialias: false });
    }
    const context = acquire();
    if (context?.isContextLost()) {
      retry();
      return dispose;
    }
    const renderer = context ? rendererCache ??= new THREE.WebGLRenderer({ canvas, context, alpha: true }) : null;
    if (!renderer && direct) {
      dispose();
      direct.onFallback();
      return dispose;
    }
    const output = renderer ? null : canvas.getContext('2d');
    const software = output && software3D(output);
    if (!renderer && !software) {
      retry();
      return dispose;
    }
    if (software) {
      delete canvas.dataset.sharedWebgl;
      softwareSurfaces.add(canvas);
      surface = undefined; // Try WebGL again on the next screen.
    }
    let shaderError = false;
    if (renderer) {
      renderer.debug.onShaderError = () => { shaderError = true; };
      cleanup(() => {
        renderer.renderLists.dispose();
        renderer.setRenderTarget(null);
        renderer.setClearColor(0, 0);
        renderer.setSize(1, 1, false);
        canvas.dataset.released = Object.values(renderer.info.memory).join(',');
      });
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, reduced || attempt ? 1 : light || direct ? 1.5 : mode === 'movie' ? 1.25 : 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.95;
      renderer.info.autoReset = false;
      renderer.shadowMap.enabled = false;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    // Spatial: a perspective encounter and an orthographic workbench are two
    // views of ONE surface. The workbench is unlit (authored face colours).
    const split=direct?.split;
    const view=split && missionViewport(canvas,split.art,split.header);
    if (view) cleanup(view.dispose);
    const scene = new THREE.Scene();
    const work = split ? new THREE.Scene() : scene;
    if (split) cleanup(() => disposeTree(work));
    cleanup(() => disposeTree(scene));
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, theme ? 2400 : 600);
    const renderCamera = direct?.camera ?? camera;
    camera.position.set(2, 4, 12);
    const ambient = new THREE.HemisphereLight('#9fc6ff', '#2a1440', 2.2);
    scene.add(ambient);
    const key = new THREE.DirectionalLight('#fff4e6', 2.2);
    key.castShadow = false;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 });
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight('#5fb8ff', 1.8);
    rim.position.set(-8, 6, -14);
    scene.add(rim);
    const pink = new THREE.PointLight('#ff4fd8', 30, 30, 2);
    if (!light || theme) scene.add(pink);
    cleanup(() => key.shadow.dispose());
    key.position.set(5, 9, -5);
    pink.position.set(-6, 4, 4);
    function lighting(bloom: boolean) {
      if (mode === 'duel') {
        // A narrow HUD needs clean silhouettes, not scenery seen through a
        // telephoto lens. The vignette lives behind the transparent surface.
        ambient.color.set('#ebf6ff');
        ambient.groundColor.set('#a8afe0');
        ambient.intensity = 2.05;
        key.color.set('#ffefda');
        key.position.set(4,6,-8);
        key.intensity = 2.8;
        rim.position.set(-5,6,3);
        rim.color.set('#81d9ff');
        rim.intensity = 2.6;
        pink.intensity = 0;
        return;
      }
      if (direct && !split) {
        if (mode === 'gacha') {
          ambient.color.set('#fff4df');
          ambient.groundColor.set('#90a5dc');
          ambient.intensity = 2.45;
          key.color.set('#fff3dc');
          key.intensity = 3.15;
          key.position.set(-7,11,10);
          rim.color.set('#85c9ff');
          rim.intensity = 2.0;
          rim.position.set(9,5,-8);
          pink.intensity = 0;
          return;
        }
        ambient.color.set('#d9f2ff');
        ambient.groundColor.set('#9e8d72');
        ambient.intensity = 2.1;
        key.color.set('#fff1d3');
        key.intensity = 2.5;
        key.position.set(-11, 24, 12);
        rim.color.set('#a1cffe');
        rim.intensity = .68;
        pink.intensity = 0;
        return;
      }
      if (!theme) {
        ambient.intensity = bloom ? .55 : 2.2;
        scene.fog = bloom ? new THREE.FogExp2('#0a1233',.011) : null;
        return;
      }
      const sun = new THREE.Vector3().fromArray(theme.sky.sun).normalize();
      if (mode !== 'stage') { sun.x *= -1; sun.z *= -1; }
      ambient.color.set(theme.hemi[0]);
      ambient.groundColor.set(theme.hemi[1]);
      ambient.intensity = Number(theme.hemi[2]) * (bloom ? 1 : 1.5);
      key.color.set(theme.key[0]);
      key.intensity = Number(theme.key[1]);
      key.position.copy(sun).multiplyScalar(40).add(new THREE.Vector3(0,6,-2.5));
      key.target.position.set(0,0,-2.5);
      key.shadow.camera.far = 90;
      key.shadow.camera.updateProjectionMatrix();
      rim.color.set(theme.rim[0]);
      rim.intensity = Number(theme.rim[1]);
      rim.position.set(-sun.x*25,9,-sun.z*25+6);
      pink.color.set(theme.accent[0]);
      pink.intensity = Number(theme.accent[1]);
      if(night){
        ambient.color.lerp(new THREE.Color('#bbdcff'),.54);
        ambient.groundColor.lerp(new THREE.Color('#4e60a6'),.68);
        ambient.intensity*=.89; key.intensity*=.9;
        rim.color.lerp(new THREE.Color('#74c8ff'),.46); rim.intensity*=1.12;
      }
      scene.environmentIntensity = theme.env;
      scene.fog = theme.fog[1] ? new THREE.FogExp2(theme.fog[0],Number(theme.fog[1])) : null;
      if(night && scene.fog)scene.fog.color.lerp(new THREE.Color('#233759'),.66);
      if (renderer) renderer.toneMappingExposure = theme.exposure;
    }
    lighting(false);
    const draw = setup({ scene:work, camera, key, pink, cleanup });
    const duel = split?.setup({ scene, camera, key, pink, cleanup });
    let quality = 3,
      frames = 0,
      slow = 0;
    let composer: EffectComposer | undefined;
    let effects = !!renderer && !direct && !attempt && !light && !reduced;
    let ready = false;
    let sized = false, checkGL = true;
    const optional: (() => void)[] = [];
    function releaseEffects() {
      composer = undefined;
      scene.environment = null;
      for (const fn of optional.splice(0)) {
        try { fn(); } catch { /* context already gone */ }
      }
    }
    cleanup(releaseEffects);
    function standard(error?: unknown) {
      if (!renderer) return;
      if (error) console.warn('Disabling 3D post-processing', error);
      effects = false;
      releaseEffects();
      renderer.resetState();
      renderer.setRenderTarget(null);
      renderer.autoClear = true;
      renderer.setClearColor(0, 0);
      renderer.shadowMap.enabled = key.castShadow = false;
      lighting(false);
    }
    function enableEffects(gl: THREE.WebGLRenderer) {
      if (!context?.getExtension('EXT_color_buffer_float')) {
        effects = false;
        return;
      }
      const pmrem = new THREE.PMREMGenerator(gl);
      const room = new RoomEnvironment();
      try {
        const env = pmrem.fromScene(room, 0.04);
        optional.push(() => env.dispose());
        scene.environment = env.texture;
      } finally {
        room.dispose();
        pmrem.dispose();
      }
      scene.environmentIntensity = 0.55;
      lighting(true);
      gl.shadowMap.enabled = key.castShadow = mode === 'stage' && (theme?.shadow ?? true);
      const chain = new EffectComposer(gl);
      optional.push(() => {
        chain.passes.forEach(p => p.dispose());
        chain.dispose();
      });
      chain.addPass(new RenderPass(scene, renderCamera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.28, 1.85);
      if (theme) [bloom.strength,bloom.radius,bloom.threshold] = theme.bloom;
      optional.push(() => bloom.materialHighPassFilter.dispose());
      chain.addPass(bloom);
      chain.addPass(new OutputPass());
      composer = chain;
    }
    let nextRatio = renderer?.getPixelRatio() ?? 1;
    function resize() {
      if (stopped) return;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      sized = w > 0 && h > 0;
      if (!sized) return;
      try {
        camera.aspect = view?.header ? view.header.width / Math.max(1,view.header.height) : w / h;
        camera.updateProjectionMatrix();
        dirty.add(canvas);
        software?.resize(w, h);
        if (renderer && renderer.getPixelRatio() !== nextRatio) renderer.setPixelRatio(nextRatio);
        renderer?.setSize(w, h, false);
        checkGL = true;
        if (effects && renderer) {
          try {
            if (Math.min(w,h) < 32) standard();
            else if (!composer) enableEffects(renderer);
            else {
              composer.setPixelRatio(renderer.getPixelRatio());
              composer.setSize(w, h);
            }
          } catch (error) { standard(error); }
        }
      } catch (error) { retry(error); }
    }
    // Resizing clears the drawing buffer, even if the size did not change.
    // ResizeObserver fires after RAF in WebKit. Defer the mutation until we
    // can also paint the replacement frame, never between draw and display.
    let pendingResize = true;
    const observer = new ResizeObserver(() => { pendingResize = true; });
    observer.observe(canvas);
    cleanup(() => observer.disconnect());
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
      if (view?.measure()) pendingResize = true;
      if (pendingResize) {
        pendingResize = false;
        resize();
        if (stopped) return;
      }
      if (!sized || (!dirty.has(canvas) && (document.hidden || !visible ||
          now - prev < (software ? 65 : light || (direct && (quality < 3 || reduced)) ? 1000 / 30 - .5 : 0)))) {
        frame = requestAnimationFrame(tick);
        return;
      }
      try {
        const dt = Math.max(0.001, Math.min(0.1, (now - prev) / 1000));
        prev = now;
        dirty.delete(canvas);
        duel?.(now / 1000, dt);
        draw(now / 1000, dt);
        if (renderer) {
          if (context?.isContextLost()) return retry();
          renderer.info.reset();
          // The same context just rendered another screen. Clear stale errors
          // before the rail's initial/resize draw, but still catch new ones.
          if (direct && checkGL && context) {
            for (let i=0; i<8 && context.getError()!==context.NO_ERROR; i++) { /* drain */ }
          }
          if (composer) {
            try {
              composer.render();
              // Some drivers report incomplete half-float targets without throwing.
              if (shaderError || (checkGL && context?.getError() !== 0)) throw Error('WebGL post-processing failed');
              checkGL = false;
            } catch (error) {
              shaderError = false;
              standard(error);
              renderer.render(scene, renderCamera);
            }
          } else if (view) view.render(renderer,scene,camera,work,renderCamera);
          else renderer.render(scene, renderCamera);
          const railError = direct && checkGL ? context?.getError() ?? 0 : 0;
          if (shaderError || railError) throw Error('3D render failed' + (railError ? ': GL ' + railError : ''));
          if (direct) {
            checkGL = false;
            if (!ready) { ready = true; direct.onReady(); }
          }
        } else software!.render(scene, camera);
        const path = software ? 'cpu' : composer ? 'bloom' : 'webgl';
        if (canvas.dataset.renderer !== path) canvas.dataset.renderer = path;
        const rig = scene.getObjectByName('robot');
        if (rig && canvas.dataset.loadout !== rig.userData.loadout) canvas.dataset.loadout = rig.userData.loadout;
        if (rig?.userData.visualKey && canvas.dataset.visualKey !== rig.userData.visualKey)
          canvas.dataset.visualKey = rig.userData.visualKey;
        const { geometries, textures } = renderer?.info.memory ?? { geometries: 0, textures: 0 };
        const memory = geometries + ',' + textures;
        if (canvas.dataset.memory !== memory) canvas.dataset.memory = memory;
        frames++;
        if (renderer && !light && now - sample > 1000) {
          const fps = (frames * 1000) / (now - sample);
          if (direct) {
            canvas.dataset[mode==='gacha' ? 'gachaFps' : 'railFps'] = String(Math.round(fps));
            canvas.dataset[mode==='gacha' ? 'gachaCalls' : 'railCalls'] = String(renderer.info.render.calls);
          }
          sample = now;
          frames = 0;
          slow = fps < (direct && (quality < 3 || reduced) ? 27 : 42) ? slow + 1 : 0;
          if (slow >= 2 && quality) {
            slow = 0;
            quality--;
            if (quality === 2) {
              nextRatio = Math.min(1, renderer.getPixelRatio() * 0.75);
              pendingResize = true;
            }
            if (quality === 1) {
              renderer.shadowMap.enabled = false;
              key.castShadow = false;
            }
            if (!quality) {
              standard();
              nextRatio = 0.8;
              pendingResize = true;
            }
          }
        }
        frame = requestAnimationFrame(tick);
      } catch (error) {
        retry(error);
      }
    }
    frame = requestAnimationFrame(tick);
  } catch (error) {
    retry(error);
  }
  return dispose;
}
