import * as THREE from 'three';
export function hexShader(color: string, scale = [26, 13]) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 1 },
      uHit: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uScale: { value: new THREE.Vector2(...scale) },
    },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uTime,uAlpha,uHit; uniform vec3 uColor; uniform vec2 uScale; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      float hx(vec2 p){p=abs(p);return max(dot(p,normalize(vec2(1.,1.732))),p.x);}
      void main(){ vec2 uv=vUv*uScale; vec2 r=vec2(1.,1.732), h=r*.5; vec2 a=mod(uv,r)-h, b=mod(uv-h,r)-h; vec2 gv=dot(a,a)<dot(b,b)?a:b; vec2 id=uv-gv;
        float d=hx(gv); float edge=smoothstep(.40,.49,d); float fres=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2);
        float wave=.5+.5*sin(uTime*5.-id.y*.8+id.x*.3); float al=(edge*(.3+.5*wave)+fres*.55+.015+uHit*.5)*uAlpha;
        gl_FragColor=vec4(uColor*(.7+edge*2.2+uHit*3.),al); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
