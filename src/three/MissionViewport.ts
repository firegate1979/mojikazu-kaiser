import type { Camera, Scene, WebGLRenderer } from 'three';

type Bounds = Pick<DOMRect, 'left'|'top'|'width'|'height'>;
export type Rect = { x:number; y:number; width:number; height:number };

/** Logical CSS pixels; Three applies the pixel ratio once. The origin of GL
 * scissors is bottom-left. In landscape the actors are LEFT of the workshop. */
export function missionRects(header:Bounds, art:Bounds) {
  const left = Math.floor(Math.min(header.left,art.left));
  const top = Math.floor(Math.min(header.top,art.top));
  const right = Math.ceil(Math.max(header.left+header.width,art.left+art.width));
  const bottom = Math.ceil(Math.max(header.top+header.height,art.top+art.height));
  const frame = (box:Bounds):Rect => ({
    x:box.left-left, y:bottom-box.top-box.height, width:box.width, height:box.height,
  });
  return { left:left-art.left, top:top-art.top, width:right-left, height:bottom-top,
    header:frame(header), art:frame(art) };
}

export function missionViewport(canvas:HTMLCanvasElement, art:HTMLElement, target:()=>HTMLElement|null) {
  let current:ReturnType<typeof missionRects>|undefined;
  const style = canvas.style;
  // Only this transparent sheet spans both the narrow model/work panel
  // and the full HUD. An absolute child would enlarge its panel's overflow
  // bounds; clipping the panel would instead erase the HUD. The hit layer
  // stays in normal flow, and both scissor rectangles remain unchanged.
  const paired = !!art.closest('[data-sample-workspace]');
  if (paired) style.position='fixed';
  return {
    measure() {
      const head = target();
      if (!head) return false;
      const box = art.getBoundingClientRect();
      const layout = missionRects(head.getBoundingClientRect(), box);
      if (paired) {
        layout.left+=box.left;
        layout.top+=box.top;
      }
      const resized = !current || current.width!==layout.width || current.height!==layout.height ||
        current.header.width!==layout.header.width || current.header.height!==layout.header.height;
      if (!current || layout.top!==current.top || layout.left!==current.left || resized) {
        style.width=layout.width+'px'; style.height=layout.height+'px';
        style.left=layout.left+'px'; style.top=layout.top+'px';
      }
      current=layout;
      return resized;
    },
    get header() { return current?.header; },
    render(gl:WebGLRenderer, head:Scene, eye:Camera, work:Scene, shot:Camera) {
      if (!current) return;
      const draw = (rect:Rect, scene:Scene, camera:Camera)=>{
        const {x,y,width,height}=rect;
        if (width<1 || height<1) return;
        gl.setViewport(x,y,width,height);
        gl.setScissor(x,y,width,height);
        gl.render(scene,camera);
      };
      // Do not leave stale geometry in the transparent gutter after a scroll,
      // orientation change, or a reflow of the instruction above the pieces.
      gl.setScissorTest(false);
      gl.clear();
      gl.setScissorTest(true);
      try {
        draw(current.header,head,eye);
        draw(current.art,work,shot);
      } finally {
        gl.setScissorTest(false);
        gl.setViewport(0,0,current.width,current.height);
      }
    },
    dispose() {
      if (paired) style.removeProperty('position');
      style.removeProperty('width'); style.removeProperty('height');
      style.removeProperty('left'); style.removeProperty('top');
    },
  };
}
