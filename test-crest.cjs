const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
const url=process.argv[2]||pathToFileURL(resolve('index.html')).href;
async function exercise(b,id,quiet=false){
 const p=await b.newPage({viewport:id===65?{width:400,height:225}:{width:390,height:844},reducedMotion:quiet?'reduce':'no-preference'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(45000);
 try{
  await p.goto(`${url}?hunt=${id}`);await p.click('#enter');await p.click('#speed');
  await p.evaluate(()=>{
   window.scenes=[];window.cues=[];window.lines=[];
   const play=LairAudio.play;
   LairAudio.play=(name,n)=>{
    if(name==='line')window.lines.push([n,document.querySelector('#win').textContent]);
    window.cues.push(name);play(name,n);
   };
   new MutationObserver(()=>{
    const el=document.querySelector('#crest:not([hidden])');
    if(!el||el.style.opacity<.85||window.scenes.at(-1)?.phase===el.dataset.phase)return;
    const value=el.querySelector('[data-value]'),box=value.getBoundingClientRect();
    window.scenes.push({phase:el.dataset.phase,label:value.innerText,text:el.innerText,tier:el.dataset.tier,
      noteSize:parseFloat(getComputedStyle(el.querySelector('small')).fontSize),
      visible:box.x>=0&&box.right<=innerWidth+1&&box.y>0&&box.bottom<=innerHeight&&value.scrollWidth<=value.clientWidth+1,
      locked:document.querySelector('#spin').disabled});
   }).observe(document.body,{subtree:true,attributes:true,attributeFilter:['style','hidden']});
  });
  await p.click('#spin');await p.waitForSelector('#receipt:enabled');
  const {scenes,cues}=await p.evaluate(()=>({scenes:window.scenes,cues:window.cues}));
  const lines=await p.evaluate(()=>window.lines);
  if(id===66)assert.deepEqual(lines,[],'The later Dragonfire award must not turn a 0.90 line into a win cue');
  if(id===1913)assert.deepEqual(lines,[['K','1.30']],'Only the second line clears the cost, after its amount is shown');
  if(id===65)assert.deepEqual(lines,[['C','24.00']]);
  if([1,2,8].includes(id)){
   assert(cues.includes('neutral'));
   assert(!cues.some(c=>['finish','line','gift','tick'].includes(c)),`Net-neutral or losing spin ${id}: ${cues}`);
  }
  if(quiet||[1,2,8,66,1913].includes(id))assert.deepEqual(scenes,[]);
  else{
   if(id===2774){
    assert.deepEqual(scenes.map(s=>s.phase),['entry','award']);
    assert.equal(scenes[1].tier,'peak');assert.equal(scenes[1].label,'117.80');
    assert.match(scenes[1].text,/demo/i,'The recording maximum must not be presented as the full game cap');
   }else if(id===930){
    assert.deepEqual(scenes.map(s=>s.phase),['entry','award']);
    assert.match(scenes[0].text,/7 free spins/i);
    assert.match(scenes[0].text,/2×/);
    assert.equal(scenes[1].tier,'dragon');
    assert.equal(scenes[1].label,'102.90');assert.match(scenes[1].text,/8 free spins/i);
    assert.deepEqual(await p.locator('#balance,#win').allTextContents(),['1,101.90','102.90']);
   }else{
    assert.deepEqual(scenes.map(s=>s.phase),['award'],'A 24× single spin should receive its own win treatment');
    assert.equal(scenes[0].tier,'big');
    assert.equal(scenes[0].label,'24.00');assert.equal(await p.locator('#balance').innerText(),'1,023.00');
   }
   assert(scenes.every(s=>s.locked&&s.visible&&s.noteSize>=10),JSON.stringify(scenes));
  }
  assert(!await p.isVisible('#crest'));assert.deepEqual(errors,[]);
 }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.EDGE});
 try{
  await Promise.all([exercise(b,66),exercise(b,1913)]);
  await exercise(b,8);
  await exercise(b,65);
  await Promise.all([exercise(b,930),exercise(b,2774),exercise(b,930,true),... [1,2].map(id=>exercise(b,id))]);
  console.log('Crests: trigger, vault, single win, quiet, neutral and small returns OK');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});