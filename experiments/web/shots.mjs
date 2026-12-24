import assert from "node:assert/strict";
import {once} from "node:events";
import {mkdirSync} from "node:fs";
import {chromium} from "../../build/web-tools/node_modules/playwright/index.mjs";
import {contrast} from "./contrast.mjs";

mkdirSync("build/shots",{recursive:true});
process.env.PORT = "0";
const {server} = await import("./serve.mjs");
await once(server,"listening");
let browser;
try {
  browser = await chromium.launch({channel:"chrome",headless:true});
  const page = await browser.newPage({viewport:{width:1440,height:960},deviceScaleFactor:2,reducedMotion:"reduce"});
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror",e=>errors.push(e.message));
  const shot = async name=>{
    await page.mouse.move(1,1);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:`build/shots/${name}.png`,animations:"disabled",caret:"hide",fullPage:true});
  };
  const ready = ()=>page.waitForSelector("#apply:enabled");
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await ready();
  await page.waitForSelector("#canvas[aria-pressed=true]");
  await contrast(page);
  await shot("1-tasks-initial");
  const search = page.getByRole("textbox",{name:"Search tasks"});
  await search.fill("rain");
  await search.press("Tab");
  await page.keyboard.press("Space");
  assert.equal(await page.textContent("#heading"),"Tasks   1 / 1 complete");
  await shot("2-tasks-search-toggle");
  await search.fill("");
  const today = (await page.inputValue("#source")).replace("Tasks   ","Today   ");
  await page.fill("#source",today);
  await page.click("#apply");
  await ready();
  const evaluate = async command=>{
    await page.fill("#expr",command);
    await page.click("#eval");
    await ready();
  };
  await evaluate(":changes");
  assert.match(await page.textContent("#log"),/reused graph.*rechecked 2/);
  await page.locator("#source").evaluate(el=>{
    const first = el.value.split("\n").findIndex(line=>line.startsWith("(signature view"));
    el.scrollTop = first * parseFloat(getComputedStyle(el).lineHeight);
  });
  await shot("3-live-edit-changes");
  await evaluate("(define square [x] (* x x))");
  await evaluate("(define square [x] (+ x x))");
  await evaluate(":compare (square 9)");
  assert.match(await page.textContent("#log"),/previous: 81\s+current: 18/);
  await shot("4-repl-compare");
  const src = await page.inputValue("#source");
  await page.fill("#source",src.replace("task.done false true","task.done false 7"));
  await page.click("#apply");
  await page.waitForSelector("[role=alert]:not(:empty)");
  assert.match(await page.textContent("[role=alert]"),/expected Bool, got Int/);
  await shot("5-rejected-edit");
  await page.click("#discard");
  await page.click("#canvas");
  await page.getByRole("searchbox").waitFor();
  await shot("6-html-controls");
  await page.click("#canvas");
  await page.waitForSelector("#canvas[aria-pressed=true]");
  await page.click("[data-app=light]");
  await contrast(page,true);
  await shot("7-lamp");
  assert.deepEqual(errors,[]);
  console.log("Saved seven verified workspace screenshots to build/shots/");
} finally {
  await browser?.close();
  server.close();
}
