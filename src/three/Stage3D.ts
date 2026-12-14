import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { disposeTree } from './geometry';

type Frame = (time: number, dt: number) => void;
export type Stage = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  key: THREE.DirectionalLight;
  pink: THREE.PointLight;
  cleanup: (fn: () => void) => void;
};
export function mount(canvas: HTMLCanvasElement, fail: () => void, setup: (stage: Stage) => Frame, mode: 'stage' | 'movie' | 'home' = 'stage') {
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
    fail();
  }
  canvas.addEventListener('webglcontextlost', lost);
  try {
    const context = canvas.getContext('webgl2', { alpha: light, antialias: mode !== 'movie', powerPreference: light ? 'low-power' : 'high-performance' });
    cleanup(() => {
      if (context && !context.isContextLost()) context.getExtension('WEBGL_lose_context')?.loseContext();
    });
    if (!context || !context.getExtension('EXT_color_buffer_float')) {
      lost();
      return dispose;
    }
    const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: light });
    cleanup(() => renderer.dispose());
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, light ? 1.5 : mode === 'movie' ? 1.25 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.info.autoReset = false;
    renderer.shadowMap.enabled = mode === 'stage';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene();
    cleanup(() => disposeTree(scene));
    if (!light) {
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
    const composer = light ? null : new EffectComposer(renderer);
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
    scene.add(new THREE.HemisphereLight('#9fc6ff', '#2a1440', light ? 2.2 : 0.55));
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
      if (light && (!visible || document.hidden || now - prev < 1000 / 30 - 0.5)) {
        frame = requestAnimationFrame(tick);
        return;
      }
      try {
        const dt = Math.max(0.001, Math.min(0.1, (now - prev) / 1000));
        prev = now;
        draw(now / 1000, dt);
        renderer.info.reset();
        if (composer && quality > 0) composer.render();
        else renderer.render(scene, camera);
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
