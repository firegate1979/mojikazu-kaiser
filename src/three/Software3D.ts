import { Color, InstancedMesh, Matrix4, Mesh, Vector3, type PerspectiveCamera, type Scene } from 'three';

// Last resort when WebGL2 cannot start. Project the same animated Three meshes
// and rasterize their triangles into a depth buffer. The canvas only presents
// the final pixels. Skip GPU-only shaders, particles and translucent effects.
export function software3D(output: CanvasRenderingContext2D) {
  const canvas = output.canvas;
  const view = new Matrix4(), mvp = new Matrix4(), instance = new Matrix4();
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const color = new Color();
  let image: ImageData, depth: Float32Array;
  return {
    resize(w: number, h: number) {
      const scale = Math.min(1, 480 / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      image = output.createImageData(canvas.width, canvas.height);
      depth = new Float32Array(canvas.width * canvas.height);
    },
    render(scene: Scene, camera: PerspectiveCamera) {
      const { width, height, data } = image;
      data.fill(0);
      depth.fill(1);
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      scene.traverseVisible(obj => {
        if (!(obj instanceof Mesh)) return;
        const mat = obj.material;
        if (!mat.visible || !mat.color || mat.opacity < .5 || !mat.depthWrite) return;
        color.copy(mat.color);
        if (mat.emissive && !mat.emissiveMap) color.add(mat.emissive);
        color.convertLinearToSRGB().multiplyScalar(255);
        const { index, attributes } = obj.geometry;
        const pos = attributes.position, normals = attributes.normal;
        const count = index ? index.count : pos.count;
        const project = (p: Vector3, i: number) => {
          p.fromBufferAttribute(pos, i).applyMatrix4(mvp);
          p.x = (1 + p.x) * width / 2;
          p.y = (1 - p.y) * height / 2;
        };
        const instances = obj instanceof InstancedMesh ? obj.count : 1;
        for (let n = 0; n < instances; n++) {
          mvp.multiplyMatrices(view, obj.matrixWorld);
          if (obj instanceof InstancedMesh) {
            obj.getMatrixAt(n, instance);
            mvp.multiply(instance);
          }
          for (let i = 0; i < count; i += 3) {
            const first = index ? index.getX(i) : i;
            project(a, first);
            project(b, index ? index.getX(i + 1) : i + 1);
            project(c, index ? index.getX(i + 2) : i + 2);
            if (Math.max(a.z,b.z,c.z) > 1 || Math.min(a.z,b.z,c.z) < -1) continue;
            const bx = b.x-a.x, by = b.y-a.y, cx = c.x-a.x, cy = c.y-a.y;
            const det = bx*cy - by*cx;
            if (Math.abs(det) < .01) continue;
            const x0 = Math.max(0, Math.ceil(Math.min(a.x,b.x,c.x)));
            const x1 = Math.min(width-1, Math.floor(Math.max(a.x,b.x,c.x)));
            const y0 = Math.max(0, Math.ceil(Math.min(a.y,b.y,c.y)));
            const y1 = Math.min(height-1, Math.floor(Math.max(a.y,b.y,c.y)));
            const shade = normals ? .78 + .26*normals.getY(first) + .16*normals.getX(first) : 1;
            for (let y=y0; y<=y1; y++) for (let x=x0; x<=x1; x++) {
              const u = ((x-a.x)*cy - (y-a.y)*cx)/det;
              const v = ((y-a.y)*bx - (x-a.x)*by)/det;
              if (u < 0 || v < 0 || u+v > 1) continue;
              const z = a.z + u*(b.z-a.z) + v*(c.z-a.z);
              const pixel = y*width+x;
              if (depth[pixel] <= z) continue;
              depth[pixel] = z;
              data[4*pixel] = color.r*shade;
              data[4*pixel+1] = color.g*shade;
              data[4*pixel+2] = color.b*shade;
              data[4*pixel+3] = 255;
            }
          }
        }
      });
      output.putImageData(image, 0, 0);
    },
  };
}
