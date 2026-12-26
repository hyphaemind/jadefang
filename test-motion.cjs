const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
const target=process.argv[2]||pathToFileURL(path.resolve('index.html')).href;
async function play(browser){
 const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 p.setDefaultTimeout(48000);p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{
  window.peaks=[];
  const fn=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(to,...extra){
   if(to===this.context.destination){
    const meter=this.context.createAnalyser(), data=new Float32Array(meter.fftSize);
    fn.call(this,meter);
    setInterval(()=>{meter.getFloatTimeDomainData(data);peaks.push(Math.max(...data.map(Math.abs)))},25);
   }
   return fn.call(this,to,...extra);
  };
 });
 await p.goto(target+'?hunt=930');await p.waitForSelector('#enter');
 assert.equal(await p.evaluate(()=>peaks.length),0);
 await p.click('#enter');await p.click('#speed');
 const sound=()=>p.evaluate(()=>LairAudio.metrics());
 assert.deepEqual(await sound(),{voices:(await sound()).voices,bed:10,level:0},'The lair must be audible between rounds');
 const rigNodes=await p.evaluate(()=>['wyrm-neck','wyrm-head','wyrm-jaw','wyrm-eye','wyrm-gaze','wyrm-pupil','wyrm-wing','wyrm-throat-fire','muzzle','muzzle-base'].every(id=>Boolean(document.getElementById(id))));
 assert(rigNodes,'All articulated dragon rig nodes must exist');
 await p.evaluate(()=>{
   window.log=[];
   const play=LairAudio.play;
   LairAudio.play=(name,n)=>{log.push([name,n]);play(name,n)};
 });
 await p.click('#spin');
 await p.waitForSelector('.strip-shell');
 assert.equal(await p.locator('#level:disabled,#higher:disabled,#lower:disabled').count(),3);
 await p.waitForSelector('.portrait[data-armor="2"]');
 await p.waitForFunction(()=>LairAudio.metrics().level===1);
 await p.evaluate(()=>{window.gift=[];new MutationObserver(()=>{if(document.querySelector('#remaining').classList.contains('gift'))gift.push(document.querySelector('#verdict').textContent)}).observe(document.querySelector('#verdict'),{childList:true})});
 await p.setViewportSize({width:844,height:390});
 await p.waitForSelector('#receipt:enabled, #errorBox[open]');
 assert(!await p.isVisible('#errorBox'),await p.locator('#reason').textContent());
 assert.deepEqual(await p.locator('#balance,#win').allTextContents(),['1,101.90','102.90']);
 assert.equal(await p.locator('.evo-plate.is-broken').count(),3);
 assert.equal(await p.locator('body.vault').count(),1);
 assert.equal(await p.evaluate(()=>gift[0]),'Vault gift spin','Only the guaranteed last vault spin is announced');
 assert.equal((await sound()).level,3);
 const {peaks,log,metrics}=await p.evaluate(()=>({peaks:window.peaks,log:window.log,metrics:Stage.debugMetrics()}));
 const count=k=>log.filter(([name])=>name===k).length;
 assert.equal(count('launch'),9);assert.equal(count('strike'),3);assert.equal(count('stop'),45);
 assert.equal(count('gift'),1);assert.equal(count('hoard'),1);assert.equal(count('vault'),1);assert.equal(count('finish'),1);
 assert.deepEqual(log.filter(([name])=>name==='strike').map(([,n])=>n),[1,2,3],'Three distinct escalating strike tiers must fire in hunt 930');
 assert(count('fire')>0&&count('line')>0);
 assert(metrics.lastFire&&Number.isFinite(metrics.lastFire.ux)&&metrics.lastFire.ux>0.2,'Dragonfire snout exit vector must project forward');
 assert(Math.max(...peaks)>.001&&Math.max(...peaks)<1);
 // Verify clean restoration of dragon armor & vault state at start of next round
 await p.click('#spin');
 await p.waitForSelector('.strip-shell');
 const resetState=await p.evaluate(()=>({
   armor:document.querySelector('.portrait').dataset.armor,
   broken:document.querySelectorAll('.evo-plate.is-broken').length,
   vault:document.body.classList.contains('vault')
 }));
 assert.deepEqual(resetState,{armor:'3',broken:0,vault:false},'Next round must cleanly restore armor=3 and exit Ember Vault');
 await p.waitForSelector('#receipt:enabled');
 await p.click('#sound');await p.waitForTimeout(150);
 assert.deepEqual(await sound(),{voices:0,bed:0,level:(await sound()).level},'Mute must stop the ambience, not hide it');
 assert.equal(await p.locator('#sound').getAttribute('aria-pressed'),'true');
 await p.goto(target+'?hunt=8');await p.click('#enter');
 assert.equal(await p.locator('#sound').getAttribute('aria-pressed'),'true');
 await p.click('#spin');await p.waitForSelector('.strip-shell');
 await p.emulateMedia({reducedMotion:'reduce'});await p.waitForSelector('#receipt:enabled');
 assert.deepEqual(await p.locator('#balance,#win').allTextContents(),['999.90','0.90']);
 assert.equal(await p.evaluate(()=>Math.max(0,...window.peaks)),0);
 assert.deepEqual(errors,[]);
 console.log('Motion, rotation, free spins, live audio and persisted mute OK',{peak:Math.max(...peaks),starts:count('launch'),stops:count('stop'),hits:count('strike')});
}
async function hunt46TwoScalesNoVault(browser){
 const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 p.setDefaultTimeout(48000);p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.goto(target+'?hunt=46');await p.click('#enter');await p.click('#speed');
  await p.evaluate(()=>{
   window.sawVault=false;window.strikes=[];
   const play=LairAudio.play;
   LairAudio.play=(name,n)=>{if(name==='strike')window.strikes.push(n);play(name,n);};
   new MutationObserver(()=>{if(document.body.classList.contains('vault'))window.sawVault=true;}).observe(document.body,{attributes:true,attributeFilter:['class']});
  });
  await p.click('#spin');
  await p.waitForSelector('#receipt:enabled');
  const info=await p.evaluate(()=>({
   armor:document.querySelector('.portrait').dataset.armor,
   broken:document.querySelectorAll('.evo-plate.is-broken').length,
   sawVault:window.sawVault,
   strikes:window.strikes,
   win:document.getElementById('win').textContent,
   fire:Stage.debugMetrics().lastFire
  }));
  assert.equal(info.armor,'1');assert.equal(info.broken,2);assert.equal(info.sawVault,false);
  assert.deepEqual(info.strikes,[1,2]);assert.equal(info.win,'69.60');
  assert(info.fire&&info.fire.portrait&&info.fire.ux>0.2,'Portrait Dragonfire must project forward out of the open mouth');
  assert.deepEqual(errors,[]);
  console.log('Hunt 46 portrait check: 2 scales broken, zero vault, forward Dragonfire OK');
 }finally{await p.close()}
}
async function hurry(browser){
 const p=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 try{
  const spin=async tap=>{
   await p.goto(target+'?hunt=2');await p.click('#enter');
   const t=await p.evaluate(()=>performance.now());
   await p.click('#spin');await p.waitForSelector('.strip-shell');
   if(tap)await p.mouse.click(300,300);
   await p.waitForSelector('#receipt:enabled');
   assert.deepEqual(await p.locator('#balance,#win').allTextContents(),['999.00','0.00']);
   return await p.evaluate(()=>performance.now())-t;
  };
  const natural=await spin(false),fast=await spin(true);
  assert(fast<natural-250,`A tap must shorten the drop: ${natural} / ${fast}`);
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
  assert.equal(await p.evaluate(()=>LairAudio.metrics().bed),0,'A hidden page must be silent');
  assert.deepEqual(errors,[]);
  console.log('Reel hurry and hidden silence OK',{natural:Math.round(natural),hurried:Math.round(fast)});
 }finally{await p.close()}
}
(async()=>{const b=await chromium.launch({executablePath:process.env.EDGE});try{await play(b);await hunt46TwoScalesNoVault(b);await hurry(b)}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
