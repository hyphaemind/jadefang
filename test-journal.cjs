const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const target=process.argv[2]||pathToFileURL(resolve('index.html')).href;
async function journal(browser,id,width,height,expect){
 const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(12000);
 try{
  await p.goto(target+'?hunt='+id);
  await p.click('#enter');await p.click('#spin');await p.waitForSelector('#receipt:enabled');
  const result=()=>p.locator('#balance,#win,#detail').allTextContents();
  const initial=await result();await p.click('#higher');
  assert.equal(await p.locator('#cost').innerText(),'2.50');
  await p.click('#receipt');
  const paper=p.locator('#paper');
  const titleLines=await p.locator('#chapter').evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);return r.getClientRects().length});
  assert.equal(titleLines,1,`Heading wrapped at ${width} px`);
  assert.match(await paper.innerText(),/Round net/i,'Receipt must show the whole round, not only the final spin');
  assert.deepEqual(await paper.locator('[data-total]').allTextContents(),['1.00',...expect]);
  if(id===930){
   assert.match(await paper.innerText(),/Ember Vault\s*6\.00/i);
   assert.equal(await paper.locator('[data-jump]').count(),9);
   const sizes=await paper.locator('[data-jump]').evaluateAll(xs=>xs.map(x=>[x.offsetWidth,x.offsetHeight]));
   assert(sizes.every(([w,h])=>w>=24&&h>=24),`Spin targets smaller than 24 px at ${width}: ${JSON.stringify(sizes)}`);
   await paper.locator('[data-jump="6"]').click();
   assert.equal(await p.locator('#pageNo').innerText(),'7 / 9');
   assert.match(await paper.innerText(),/75\.70/);
   assert.equal(await paper.locator('[data-symbol]').count(),20);
   await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');
   assert.deepEqual(await paper.locator('[data-symbol]').evaluateAll(list=>list.map(x=>x.dataset.symbol).join('')), 'ECSSKTSSKCCSTECSSSCS');
   assert.match(await paper.innerText(),/11\.00/);
   assert.deepEqual(await paper.locator('.is-hit').evaluateAll(nodes=>nodes.map(el=>el.dataset.symbol)),['S','S','S']);
   await p.keyboard.press('ArrowRight');assert.match(await paper.innerText(),/Round net/i);
   await p.keyboard.press('ArrowLeft');assert.match(await paper.innerText(),/11\.00/);
   await p.click('[data-summary]');assert.match(await paper.innerText(),/Round net/i);
  }
  await p.keyboard.press('Escape');assert.deepEqual(await result(),initial);
  assert.deepEqual(errors,[]);
 }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.EDGE});
 try{
  await journal(b,930,390,844,['102.90','+101.90']);
  await Promise.all([[930,400,225,['102.90','+101.90']],[2,1366,768,['0.00','-1.00']],[8,390,844,['0.90','-0.10']],[1,320,568,['1.00','0.00']]].map(args=>journal(b,...args)));
  console.log('Round journal: accepted cost, net, exact board, jump and unchanged balance OK');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
