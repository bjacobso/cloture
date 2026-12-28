import assert from "node:assert/strict";
import {once} from "node:events";
import {chromium} from "../../build/web-tools/node_modules/playwright/index.mjs";

process.env.PORT="0";
const {server}=await import("./serve.mjs");
if(!server.listening) await once(server,"listening");
const browser=await chromium.launch({channel:"chrome",headless:true});
try {
  const page=await browser.newPage({viewport:{width:780,height:900}});
  page.setDefaultTimeout(5000);
  const model=async()=>JSON.parse(await page.textContent("#model"));
  const heading=async text=>page.waitForFunction(s=>document.querySelector("#heading").textContent.includes(s),text);
  const open=async()=>{
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.click("[data-app=review]");
    await page.waitForSelector("#import");
    await page.waitForSelector("#canvas[aria-pressed=true]");
  };
  const scroll=async delta=>{
    await page.locator("#surface").hover();
    await page.mouse.wheel(0,delta);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  };
  const press=async name=>{
    const item=page.getByRole("switch",{name});
    await scroll(-3000);
    for(let i=0;i<8&&!await item.isVisible();i++) await scroll(130);
    await item.press("Space");
    assert.equal(await page.textContent("[role=alert]"),"");
  };
  const type=async (name,value)=>{
    await scroll(-3000);
    const field=page.getByRole("textbox",{name});
    await field.focus();
    await page.keyboard.insertText(value);
  };
  await open();
  await page.setInputFiles("#import","examples/expenses/sample.txt");
  await heading("Expenses: 32 · errors: 8");
  const source=await page.inputValue("#source");
  const batch=await model();
  const change=async limit=>{
    await page.fill("#source",source.replace("[configured] configured",`[configured] ${limit}`));
    await page.click("#apply");
    await page.waitForFunction(()=>!document.querySelector("#apply").disabled);
  };
  await change("1500");
  await page.getByRole("switch",{name:/ana meal 18.00 · rejected/}).first().waitFor();
  await page.fill("#expr",":changes");
  await page.click("#eval");
  await page.waitForFunction(()=>document.querySelector("#log").textContent.includes("rechecked 6"));
  await change('"bad"');
  await page.waitForSelector("[role=alert]:not(:empty)");
  assert.deepEqual(await model(),batch);
  await page.click("#discard");
  await page.click("#undo");
  await page.getByRole("switch",{name:/ana meal 18.00 · approved/}).first().waitFor();
  assert.deepEqual(await model(),batch);
  await type("Search expenses","sam");
  assert.equal((await model()).query,"sam");
  await press(/^Status:/);
  await press(/^Category:/);
  await heading("Expenses: 0 ");
  await press(/^Category:/);
  await press(/sam travel 52.10/);
  await heading("Policy: review · lee");
  await type(/Review note/,"Receipt checked");
  await press(/^Approve$/);
  await press("Approved totals");
  await heading("reviewer: 52.10");
  await heading("travel: 52.10");
  await press("Back to queue");
  await scroll(-3000);
  await page.getByRole("textbox",{name:"Search expenses"}).focus();
  for(let i=0;i<3;i++) await page.keyboard.press("Backspace");
  await press(/^Category:/);
  await press(/^Status:/);
  await press(/^Status:/);
  await press(/ana meal 25.00/);
  await heading("receipt-required");
  await type(/Review note/,"No receipt");
  await press(/^Reject$/);
  const saved=await model();
  assert.deepEqual(saved.queue.slice(1,3).map(r=>[r.override,r.note]),
    [["approved","Receipt checked"],["rejected","No receipt"]]);
  await page.click("#snapshot");
  await page.waitForFunction(()=>localStorage.getItem("forma:workspace:v1:review")!==null);
  await open();
  await page.click("#resume");
  await page.waitForFunction(()=>JSON.parse(document.querySelector("#model").textContent).queue.length===32);
  assert.deepEqual(await model(),saved);
  assert.equal(await page.getAttribute("#canvas","aria-pressed"),"true");
  console.log("Chrome Blood UI: import, filters, search, notes, decisions, totals and reload passed");
} finally { await browser.close(); server.close(); }
