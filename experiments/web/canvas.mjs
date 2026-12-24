import {openWindow} from "./scene/window.js";
import {drawQuads2d, labels} from "./scene/render.js";

export async function openScene(canvas) {
  const width = 400, height = 320, scale = 2;
  const response = await fetch("./scene/surface.wasm");
  if (!response.ok) throw Error("Build the ui.web scene first");
  const surface = await openWindow(await response.arrayBuffer(), width, height, true);
  canvas.dataset.opens = String(Number(canvas.dataset.opens ?? 0) + 1);
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  return {
    close: () => surface.close(),
    paint(panel, rows) {
      const nodes = [...panel.children];
      surface.setRows(rows);
      const frame = surface.step(performance.now());
      drawQuads2d(ctx,frame,width,height,scale);
      labels(ctx,frame.runs,width,height,scale,"all",false);
      // Keep the original DOM input, selection and accessible names. Match
      // controls to the scene's interactive rows in layout order.
      let next = 0;
      for (const [i,node] of nodes.entries()) {
        if (node.dataset.kind === "heading") continue;
        const control = frame.controls[next++];
        if (!control || control.name !== rows[i].label) throw Error("Incomplete scene controls");
        const [x,y,w,h] = control.rect;
        Object.assign(node.style,{left:`${100*x/width}%`,top:`${100*y/height}%`,
          width:`${100*w/width}%`,height:`${100*h/height}%`});
      }
    }
  };
}
