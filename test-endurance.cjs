const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
const url=process.argv[2]||pathToFileURL(resolve('index.html')).href;
const rounds=Number(process.env.ROUNDS||50), rate=Number(process.env.CPU||4);
const hunts=[2,930,8,66,1913,65,46,81];
(async()=>{
 const b=await chromium.launch({executablePath:process.env.EDGE,args:['--js-flags=--expose-gc','--enable-precise-memory-info']});
 try{
  const p=await b.newPage({viewport:{width:390,height:844}}),errors=[];
  p.setDefaultTimeout(120000);p.on('pageerror',e=>errors.push(e.message));
  const cdp=await p.context().newCDPSession(p);
  await p.goto(url);await p.click('#enter');await p.click('#speed');
  const sample=()=>p.evaluate(()=>{gc();gc();return {heap:+(performance.memory.usedJSHeapSize/1e6).toFixed(2),nodes:document.querySelectorAll('*').length,
   overlays:document.querySelectorAll('.strip-shell,.evo-sweep-layer,.evo-hoard-canvas,.evo-relics-canvas').length,...LairAudio.metrics()}});
  await cdp.send('Emulation.setCPUThrottlingRate',{rate});
  await p.evaluate(()=>{window.gaps=[];let last=0;const tick=t=>{if(last)gaps.push(t-last);last=t;requestAnimationFrame(tick)};requestAnimationFrame(tick)});
  const round=async id=>{
   await p.evaluate(id=>{const books=probe.books;probe.first=books.find(b=>b.id===id);document.querySelector('#spin').click()},id);
   await p.waitForFunction(()=>!document.querySelector('#spin').disabled);
  };
  await p.evaluate(()=>{const play=RoundSource.prototype.play;RoundSource.prototype.play=function(n){window.probe=this;return play.call(this,n)};document.querySelector('#spin').click()});
  await p.waitForFunction(()=>window.probe&&!document.querySelector('#spin').disabled);
  let start;
  for(let i=0;i<rounds;i++){await round(hunts[i%hunts.length]);if(i===hunts.length-1){await round(2);start=await sample();}}
  await round(2);
  await p.waitForTimeout(1500);
  const end=await sample();
  const gaps=(await p.evaluate(()=>gaps)).sort((a,b)=>a-b),at=q=>+gaps[Math.floor(gaps.length*q)].toFixed(1);
  const report={rounds,cpu:rate,frames:gaps.length,ms:{p50:at(.5),p95:at(.95),p99:at(.99)},start,end};
  console.log(JSON.stringify(report,null,1));
  assert.deepEqual(errors,[]);
  assert.equal(end.overlays,0);assert.equal(end.voices,0);
  assert(end.bed<=10);assert(Math.abs(end.nodes-start.nodes)<=8,'DOM nodes leaked');
  assert(end.heap-start.heap<6,'Heap grew by more than 6 MB');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
