import assert from "node:assert/strict";

// Read the composite, including GPU output. Exclude the indicator, borders
// and focus ring. Compare the ink cores to blank space on the same row.
export async function contrast(page, lamp=false) {
  const surface = page.locator("#surface, #preview > canvas").first();
  const shot = await surface.screenshot({scale:"device"});
  const ratios = await surface.evaluate(async (el,{png,lamp})=>{
    const image = new Image();
    image.src = "data:image/png;base64,"+png;
    await image.decode();
    const {width,height} = image;
    const ctx = new OffscreenCanvas(width,height).getContext("2d");
    ctx.drawImage(image,0,0);
    const pixels = ctx.getImageData(0,0,width,height).data;
    const scale = height/320;
    function linear(v) {
      const x = v/255;
      return x<=0.04045 ? x/12.92 : ((x+0.055)/1.055)**2.4;
    }
    function lum(x,y) {
      const i = 4*(y*width+x);
      return 0.2126*linear(pixels[i])+0.7152*linear(pixels[i+1])+0.0722*linear(pixels[i+2]);
    }
    const bounds = el.getBoundingClientRect();
    const controls = [...document.querySelectorAll("#access input,#access button, .scene section label,.scene section input[type=search]")];
    const regions = controls.filter(node=>{
      const box=node.getBoundingClientRect();
      return box.height>=24 && box.top>=bounds.top && box.bottom<=bounds.bottom;
    }).map(node=>{
      const box = node.getBoundingClientRect();
      const field = node.tagName==="INPUT";
      const name = node.value || node.ariaLabel || node.textContent;
      return [name,box.left-bounds.left+(field?6:23),box.top-bounds.top+4,box.height-8];
    });
    regions.push(["heading",24,lamp?64:24,24]);
    return regions.map(([label,x,y,h])=>{
      const ink = [];
      for (let j=Math.ceil(y*scale);j<(y+h)*scale;j++)
        for (let i=Math.ceil(x*scale);i<width-60*scale;i++) ink.push(lum(i,j));
      ink.sort((a,b)=>a-b);
      const bg = lum(Math.round(width-48*scale),Math.round((y+h/2)*scale));
      return [label,(bg+0.05)/(ink[Math.ceil(4*scale)]+0.05)];
    });
  },{png:shot.toString("base64"),lamp});
  const summary = ratios.map(([name,r])=>`${name}: ${r.toFixed(2)}:1`).join(", ");
  assert.ok(ratios.length>=2 && ratios.every(([,r])=>r>=4.5),`Contrast below 4.5:1: ${summary}`);
  console.log(summary);
}
