const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const {chromium}=require('playwright-core');
const url=process.argv[2]||pathToFileURL(resolve('index.html')).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.EDGE});
 try{
  const p=await browser.newPage({viewport:{width:844,height:390},deviceScaleFactor:3});
  await p.addInitScript(()=>{
   const connect=AudioNode.prototype.connect;
   const inputs=new Map();
   AudioNode.prototype.connect=function(to,...args){
    if(this instanceof ConvolverNode)window.room=to;
    if(this instanceof GainNode&&to instanceof GainNode){
     if(this===window.room)window.ambience=inputs.get(to);
     if(!inputs.has(to))inputs.set(to,this);
    }
    return connect.call(this,to,...args);
   };
  });
  await p.goto(url+'?hunt=66');await p.click('#enter');
  const errors=[];
  for(const [width,height] of [[844,390],[400,225],[568,320],[390,844],[320,568],[1366,768],[768,1024]]){
   await p.setViewportSize({width,height});
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   const bad=await p.evaluate(()=>{
    const r=document.querySelector('.dock').getBoundingClientRect();
    return ['rules','sound','speed','level','higher','lower','spin'].filter(id=>{
     const el=document.getElementById(id),b=el.getBoundingClientRect();
     return b.width<23.98||b.height<23.98||b.left<r.left-1||b.right>r.right+1||b.top<r.top-1||b.bottom>r.bottom+1||
      ![.2,.5,.8].every(t=>el.contains(document.elementFromPoint(b.left+t*b.width,b.top+t*b.height)));
    });
   });
   if(bad.length)errors.push([width,height,bad]);
  }
  assert.deepEqual(errors,[],'Unreachable controls or separated dock: '+JSON.stringify(errors));
  await p.setViewportSize({width:844,height:390});
  await p.waitForSelector('#grid .cell .glyph.painted');
  const faces=await p.locator('#grid .cell .glyph').evaluateAll(list=>list.map(el=>{
   const b=el.getBoundingClientRect(),layers=el.querySelectorAll('canvas');
   return layers.length>=3&&[...layers].every(c=>c.width>=Math.floor(Math.min(b.width,b.height)*devicePixelRatio)-1);
  }));
  assert.equal(faces.filter(Boolean).length,20,'Every resting symbol needs native resolution and independent parts');
  const moving=()=>p.locator('#grid .cell canvas').evaluateAll(parts=>[...new Set(parts.filter(el=>el.getAnimations().length).map(el=>el.closest('.cell').dataset.relic))].sort());
  assert.deepEqual(await moving(),['O','T'],'Only the inner swirl and flames move at rest');
  await p.emulateMedia({reducedMotion:'reduce'});
  assert.deepEqual(await moving(),[],'The intact symbols must hold still');
  const rimDiff=await p.locator('#grid .cell .glyph.O').first().evaluate(async el=>{
   const parts=[...el.querySelectorAll('canvas')], w=parts[0].width;
   const reference=new Image();
   reference.src='data:image/svg+xml;base64,'+getComputedStyle(el).getPropertyValue('--img').split('base64,')[1].split(/["')]/)[0];
   await reference.decode();
   const pixels=images=>{
    const tile=document.createElement('canvas');tile.width=tile.height=w;
    const ctx=tile.getContext('2d');
    for(const img of images)ctx.drawImage(img,0,0,w,w);
    return ctx.getImageData(0,0,w,w).data;
   };
   const full=pixels([reference]),split=pixels(parts);
   let n=0;
   for(let y=0;y<w*.4;y++)for(let x=0;x<w;x++){
    if(Math.hypot((x+.5)*256/w-128,(y+.5)*256/w-103)<96)continue;
    const k=(y*w+x)*4;
    if(Math.abs(full[k+2]-split[k+2])>16||Math.abs(full[k+3]-split[k+3])>16)n++;
   }
   return n;
  });
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.click('#spin');
  await p.waitForSelector('.strip-shell');
  assert(await p.locator('.film-cell canvas.trail').count()>0,'The intermediate reel strip needs baked vertical streaks');
  await p.waitForFunction(()=>document.querySelector('#magic').width!==300);
  const pixels=await p.locator('#magic').evaluate(el=>[el.width,Math.round(el.getBoundingClientRect().width*2)]);
  assert.equal(pixels[0],pixels[1],'The first burst should be rendered at up to double density');
  const levels=await p.evaluate(()=>{
   const scale=densityBudget();
   const samples=[scale(0)];
   for(let frame=1;frame<=80;frame++){
    scale(25);
    if([39,40,80].includes(frame))samples.push(scale());
   }
   return samples;
  });
  assert.deepEqual(levels,[2,2,1.5,1],'Adapt quality only after each full slow second');
  await p.waitForFunction(()=>window.ambience?.gain.value<.6&&window.room?.gain.value>0&&document.querySelector('.portrait.charge'));
  await p.waitForFunction(()=>{
   if(!window.firedAt)window.firedAt=room.context.currentTime;
   return room.context.currentTime-firedAt>.22;
  });
  await p.keyboard.press('Escape');
  await p.waitForSelector('#receipt:enabled');
  await p.waitForFunction(()=>room.context.currentTime-firedAt>.32);
  const mix=await p.evaluate(()=>[room.gain.value,ambience.gain.value,LairAudio.metrics().bed,document.querySelector('#win').textContent]);
  console.log({rimDiff,mix});
  assert.deepEqual(mix,[0,1,10,'2.80'],'Escape must cut the reverb and restore the ambience without changing the return');
  assert.equal(rimDiff,0,'Orb clouds must stay inside the glass in reduced motion');
  await p.evaluate(()=>LairAudio.play('tap'));
  await p.waitForFunction(()=>room.gain.value>.1);
  console.log('Seven dock sizes and adaptive fire OK');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});