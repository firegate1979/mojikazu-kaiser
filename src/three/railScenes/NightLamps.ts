import * as THREE from 'three';

// All the lights on a diorama share one depth-tested, additive draw. They
// are world-space quads facing the current camera, not screen-space sprites,
// ray targets, point lights or a bloom pass. Only beacon centres parented
// to moving scenery need a CPU update. No texture, render target or clock.
export class NightLamps {
  private positions:number[]=[];
  private indices:number[]=[];
  private uv:number[]=[];
  private inks:number[]=[];
  private optics:number[]=[];
  private beacons:{first:number; rig:THREE.Object3D; local:THREE.Vector3}[]=[];

  add(x:number,y:number,z:number,ink:string,radius:number,phase=0,relay=0,rig?:THREE.Object3D,star=false) {
    const first=this.positions.length/3;
    if(rig) this.beacons.push({first,rig,local:new THREE.Vector3(x,y,z)});
    const color=new THREE.Color(ink);
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      this.positions.push(x,y,z);
      this.uv.push(u,v);
      this.inks.push(color.r,color.g,color.b);
      this.optics.push(radius,phase,relay,Number(star));
    }
    this.indices.push(first,first+1,first+2,first,first+2,first+3);
  }

  attach(parent:THREE.Group) {
    const geo=new THREE.BufferGeometry();
    const centres=new THREE.Float32BufferAttribute(this.positions,3);
    geo.setAttribute('position',centres);
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    geo.setAttribute('ink',new THREE.Float32BufferAttribute(this.inks,3));
    geo.setAttribute('optics',new THREE.Float32BufferAttribute(this.optics,4));
    geo.setIndex(this.indices);
    const elapsed={value:0},engine={value:new THREE.Vector3()};
    const mat=new THREE.ShaderMaterial({
      transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,
      uniforms:{elapsed,engine},
      vertexShader:`
        uniform float elapsed;
        uniform vec3 engine;
        attribute vec3 ink;
        attribute vec4 optics;
        varying vec2 p;
        varying vec4 lamp;
        varying float sparkle;
        void main() {
          vec4 eye=modelViewMatrix*vec4(position,1.);
          vec4 train=viewMatrix*vec4(engine,1.);
          // Dim even a high, foreground lamp if it would overlap the train.
          float mask=smoothstep(1.15,2.15+optics.x,length(eye.xy-train.xy));
          float cycle=.5+.5*cos(elapsed*1.64-optics.y);
          float gain=mix(.78+.22*cycle,.22+.78*pow(cycle,4.),optics.z);
          p=uv;
          sparkle=optics.w;
          lamp=vec4(ink,mask*gain);
          eye.xy+=p*optics.x*(.88+.12*gain);
          gl_Position=projectionMatrix*eye;
        }`,
      fragmentShader:`
        varying vec2 p;
        varying vec4 lamp;
        varying float sparkle;
        void main() {
          float r=length(p);
          float hot=1.-smoothstep(.095,.22,r);
          float halo=pow(max(0.,1.-r),2.6);
          float crossRay=(1.-smoothstep(.03,.14,min(abs(p.x),abs(p.y))))*(1.-smoothstep(.13,.88,r));
          float power=.53*halo+.78*hot+sparkle*crossRay;
          gl_FragColor=vec4(mix(lamp.rgb,vec3(1.),hot*.42),lamp.a*min(1.,power));
          #include <colorspace_fragment>
        }`,
    });
    const lights=new THREE.Mesh(geo,mat);
    lights.name='night-lanterns';
    lights.frustumCulled=false;
    lights.raycast=()=>{};
    parent.add(lights);
    const active=this.beacons,spot=new THREE.Vector3();
    const rigs=new Set(active.map(({rig})=>rig));
    if(active.length) centres.setUsage(THREE.DynamicDrawUsage);
    return (time:number,train:Readonly<THREE.Vector3>)=>{
      elapsed.value=time;
      engine.value.copy(train);
      engine.value.y+=.86;
      if(!active.length) return;
      // parent is the untransformed rail world. Update just the ancestors
      // of moving lanterns after the scenery has advanced.
      for(const rig of rigs) rig.updateWorldMatrix(true,false);
      for(const {first,rig,local} of active) {
        spot.copy(local).applyMatrix4(rig.matrixWorld);
        for(let j=0;j<4;j++) centres.setXYZ(first+j,spot.x,spot.y,spot.z);
      }
      centres.needsUpdate=true;
    };
  }
}
