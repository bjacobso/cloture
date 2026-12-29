import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {once} from "node:events";
import {contrast} from "./contrast.mjs";
import {upgrade} from "./task-upgrade.mjs";
import {chromium} from "../../build/web-tools/node_modules/playwright/index.mjs";

const browser = await chromium.launch({channel:"chrome",headless:true});
let server;
try {
  if (process.argv.includes("--serve")) {
    process.env.PORT = "0";
    ({server} = await import("./serve.mjs"));
    await once(server,"listening");
    process.env.PORT = String(server.address().port);
  }
  // The desktop reference is 400 points wide. Compare at that width first.
  const page = await browser.newPage({viewport:{width:1112,height:900}});
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.addInitScript(() => {
    window.painted = [];
    const write = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text,...args) {
      window.painted.push(text);
      return write.call(this,text,...args);
    };
  });
  await page.goto(`http://127.0.0.1:${process.env.PORT || 48137}/`);
  await page.waitForFunction(() => window.painted.length || document.querySelector("[role=alert]").textContent);
  const check = async label => {
    assert.equal(await page.textContent("[role=alert]"), "");
    assert.equal(await page.getAttribute("#canvas","aria-pressed"),"true");
    assert.equal(await page.textContent("#heading"), label);
    assert.equal(await page.locator("section input").count(),0);
    const painted = await page.evaluate(() => window.painted.splice(0));
    assert.ok(painted.includes(label), JSON.stringify(painted));
  };
  await contrast(page);
  const desktop = spawnSync("build/forma-ui",["experiments/ui/ui.lisp","experiments/ui/tasks.lisp",
    "--rects","--headless-render","build/canvas-desktop.png","--frames","3"],{encoding:"utf8",stdio:["ignore","pipe","pipe"]});
  assert.equal(desktop.status,0,desktop.stderr);
  const native = desktop.stderr.split("\n").filter(s=>s.startsWith("rect|")).map(s=>{
    const [,name,...rect] = s.split("|");
    return [name,...rect.map(Number)];
  });
  assert.equal(native.length,4);
  assert.deepEqual(await page.locator("#access>*").evaluateAll(nodes=>nodes.map(node=>{
    const box = node.getBoundingClientRect(), root = node.parentNode.getBoundingClientRect();
    return [node.ariaLabel,box.left-root.left,box.top-root.top,box.width,box.height];
  })),native);
  await check("Tasks   1 / 3 complete");
  const original = await page.inputValue("#source");
  const fieldTop = () => page.locator("#access input").first().evaluate(node =>
    node.getBoundingClientRect().top-node.parentNode.getBoundingClientRect().top);
  const top = await fieldTop();
  await page.fill("#source",'(define banner [key label] (assoc (heading key label) :active true))\n'
    +original.replace('(heading "count"', '(banner "count"'));
  await page.click("#apply");
  await page.waitForFunction(() => !document.querySelector("#apply").disabled);
  assert.equal(await fieldTop(),top+22);
  await page.click("#undo");
  await page.waitForFunction(() => !document.querySelector("#apply").disabled);
  assert.equal(await fieldTop(),top);
  const cdp = await page.context().newCDPSession(page);
  async function controls() {
    const {nodes} = await cdp.send("Accessibility.getFullAXTree");
    return nodes.filter(n=>!n.ignored && (n.role.value==="switch" ||
      (n.role.value==="textbox" && n.name.value==="Search tasks")))
      .map(n=>[n.role.value,n.name.value,n.properties.find(p=>p.name==="checked")?.value.value ?? n.value?.value ?? ""]);
  }
  assert.deepEqual(await controls(),[
    ["textbox","Search tasks",""],["switch","book train","false"],
    ["switch","pack bag","false"],["switch","call sam","true"]
  ]);
  assert.equal(await page.locator("#access").evaluate(el=>getComputedStyle(el).opacity),"0");
  const search = page.getByRole("textbox",{name:"Search tasks"});
  await search.focus();
  for (const label of ["book train","pack bag","call sam"]) {
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(()=>document.activeElement.ariaLabel),label);
  }
  await search.focus();
  await cdp.send("Input.imeSetComposition",{text:"に",selectionStart:1,selectionEnd:1});
  assert.equal(await search.inputValue(),"に");
  await cdp.send("Input.insertText",{text:"日"});
  assert.deepEqual(await controls(),[["textbox","Search tasks","日"]]);
  assert.equal(JSON.parse(await page.textContent("#model")).query,"日");
  await page.keyboard.press("Backspace");
  for (const [i,key] of [..."rainx"].entries()) {
    await page.keyboard.type(key);
    assert.equal(await search.evaluate(el=>el===document.activeElement && el.selectionStart),i+1);
    assert.equal(await page.getAttribute("#surface","data-opens"),"1");
  }
  await search.press("Backspace");
  await check("Tasks   0 / 1 complete");
  await search.press("Tab");
  await page.keyboard.press("Space");
  await check("Tasks   1 / 1 complete");
  await contrast(page);
  assert.deepEqual(await controls(),[["textbox","Search tasks","rain"],["switch","book train · selected","true"]]);
  assert.equal(await page.getByRole("switch",{name:/book train.*selected/}).isChecked(), true);
  const source = await page.inputValue("#source");
  await page.fill("#source",source.replace("Tasks   ", "Today   "));
  await page.click("#apply");
  await page.waitForFunction(() => !document.querySelector("#apply").disabled);
  await check("Today   1 / 1 complete");
  await page.fill("#source","(define broken");
  await page.click("#apply");
  await page.waitForSelector("[role=alert]:not(:empty)");
  assert.equal(await page.textContent("#heading"),"Today   1 / 1 complete");
  await page.click("#discard");
  await page.click("#snapshot");
  await page.reload();
  await page.click("#resume");
  await page.waitForFunction(() => document.querySelector("#heading")?.textContent.startsWith("Today"));
  assert.equal(await search.inputValue(),"rain");
  await page.waitForSelector("#canvas[aria-pressed=true]");
  await check("Today   1 / 1 complete");
  assert.equal(await page.isVisible("#migration"),false);
  for (const action of ["migrate","upgrade"]) {
    await page.fill("#source",upgrade(source));
    await page.click(`#${action}`);
    await page.waitForFunction(() => !document.querySelector("#apply").disabled);
    await check("Tasks   0 / 0 complete");
    assert.equal(await search.inputValue(),"rain");
    await page.click("#undo");
    await page.waitForFunction(() => !document.querySelector("#apply").disabled);
    await check("Today   1 / 1 complete");
  }
  await page.click("[data-app=light]");
  await contrast(page,true);
  assert.deepEqual(await controls(),[["switch","Reading lamp","false"]]);
  const lamp = await page.getByRole("switch").boundingBox();
  await page.mouse.click(lamp.x+10,lamp.y+12);
  await check("Light on");
  assert.deepEqual(await controls(),[["switch","Reading lamp","true"]]);
  assert.equal(await page.getByRole("switch",{name:"Reading lamp"}).isChecked(), true);
  assert.equal(await page.getAttribute("#canvas","aria-pressed"),"true");
  await page.click("#canvas");
  assert.equal(await page.isVisible("canvas"),false);
  await page.click("#canvas");
  await page.waitForSelector("#canvas[aria-pressed=true]");
  await check("Light on");
  await page.route("**/scene/surface.wasm", route => route.fulfill({status:404}));
  await page.reload();
  await page.waitForSelector("#renderer-note");
  assert.equal(await page.isVisible("canvas"),false);
  await page.getByRole("searchbox",{name:"Search tasks"}).fill("rain");
  assert.equal(await page.textContent("h1"),"Tasks   0 / 1 complete");
  await page.unroute("**/scene/surface.wasm");
  await page.click("#canvas");
  await page.waitForSelector("#canvas[aria-pressed=true]");
  await check("Tasks   0 / 1 complete");
  assert.equal(await page.isVisible("#renderer-note"),false);
  await page.reload();
  await page.waitForSelector("#access input");
  const extra=Array.from({length:16},(_,i)=>`{:id "more${i}" :title "Task ${i}" :done false}`).join("\n");
  await page.fill("#source",source.replace(":done true}]",`:done true}\n${extra}]`));
  await page.click("#apply");
  await page.waitForFunction(()=>!document.querySelector("#apply").disabled);
  await page.click("#reset");
  await page.waitForFunction(()=>document.querySelector("#heading").textContent.includes("19 complete"));
  for(const width of [390,780]) {
    await page.setViewportSize({width,height:900});
    await page.waitForFunction(()=>Math.abs(document.querySelector("#access input").getBoundingClientRect().width-
      (document.querySelector("#surface").clientWidth-48))<2);
    const surface=await page.locator("#surface").boundingBox();
    assert.ok(width===390?surface.width<370:surface.width>=630);
    await contrast(page);
    assert.ok((await controls()).some(([role,label])=>role==="switch"&&label==="book train"));
    await page.mouse.move(surface.x+80,surface.y+150);
    await page.mouse.wheel(0,1200);
    await page.waitForFunction(()=>[...document.querySelectorAll("#access button")].some(b=>{
      const box=b.getBoundingClientRect(), frame=document.querySelector("#surface").getBoundingClientRect();
      return b.ariaLabel.startsWith("Task 15")&&box.height>=24&&box.top>=frame.top&&box.bottom<=frame.bottom;
    }));
    const last=page.getByRole("switch",{name:/^Task 15/});
    assert.ok((await controls()).some(([role,label])=>role==="switch"&&label.startsWith("Task 15")));
    await last.focus();
    await page.keyboard.press("Space");
    assert.equal(await last.isChecked(),width===390);
    assert.ok((await controls()).some(([role,label,state])=>role==="switch"&&
      label.startsWith("Task 15")&&state===String(width===390)));
    await page.mouse.wheel(0,-1200);
    await page.waitForSelector("#access input");
  }
  assert.deepEqual(errors,[]);
  console.log("Chrome: 19 tasks at two widths, scrolling, accessibility, contrast, keyboard, reload, rollback, resume, lamp and fallback passed");
} finally { server?.close(); await browser.close(); }
