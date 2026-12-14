import * as THREE from 'three';
import { V, grp, mesh, cyl, glowMat, hdr, PI } from './geometry';

export function trail(scene: THREE.Scene, light: string) {
  const n = 24,
    geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const al = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) al[i * 2] = al[i * 2 + 1] = 1 - i / n;
  geo.setAttribute('alpha', new THREE.BufferAttribute(al, 1));
  const idx = [];
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setIndex(idx);
  const ribbon = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: hdr(light, 3) } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `attribute float alpha; varying float vA; void main(){ vA=alpha; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 uColor; varying float vA; void main(){ gl_FragColor=vec4(uColor,vA*vA*.85); }`,
    }),
  );

  ribbon.frustumCulled = false;
  scene.add(ribbon);
  const path: THREE.Vector3[][] = [];
  return (active: boolean, base: THREE.Vector3, tip: THREE.Vector3) => {
    if (!active) path.length = 0;
    else path.unshift([base, tip]);
    if (path.length > n) path.pop();
    ribbon.visible = path.length > 1;
    if (!ribbon.visible) return;
    for (let i = 0; i < n; i++) {
      const [a, b] = path[Math.min(i, path.length - 1)];
      geo.attributes.position.setXYZ(i * 2, a.x, a.y, a.z);
      geo.attributes.position.setXYZ(i * 2 + 1, b.x, b.y, b.z);
    }
    geo.attributes.position.needsUpdate = true;
  };
}

export function laserBeam(scene: THREE.Object3D, light: string, reduced=false) {
  const beam = grp(scene);
  const layers = [0.45, 1, 1.9].map((ratio, i) => {
    const geometry = cyl(ratio, ratio, 1, 28);
    geometry.translate(0, 0.5, 0);
    return mesh(geometry, i===0 ? new THREE.MeshBasicMaterial({color:reduced?light:'#fff'}) : glowMat(light, reduced?.65:[3, 2, 0.8][i], [1, 0.65, 0.23][i]), beam, undefined, undefined, null, false);
  });
  const rings = Array.from({ length: 7 }, () =>
    mesh(new THREE.TorusGeometry(1, 0.08, 8, 32), glowMat('#fff', reduced?.6:1.4, reduced?.18:.5), beam, [0, 0, 0], [PI / 2, 0, 0], null, false),
  );
  return (from: THREE.Vector3, to: THREE.Vector3, power: number, u: number) => {
    beam.visible = u > 0 && u < 0.9;
    if (!beam.visible) return;
    const dir = to.clone().sub(from),
      len = dir.length() * Math.min(1, u * 4);
    beam.position.copy(from);
    beam.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
    const r = (0.22 + power * 0.085) * Math.min(1, (0.9 - u) * 5);
    layers.forEach((m) => m.scale.set(r, len, r));
    rings.forEach((m, i) => {
      m.position.y = ((u * 2 + i / 7) % 1) * len;
      m.scale.setScalar(r * (1.9 + Math.sin(u * 30 + i) * 0.2));
    });
  };
}
