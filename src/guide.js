const Guide = (()=>{
  const $=id=>document.getElementById(id), book=$('book'), r=config.rules;
  const symbol=k=>`<i class="inline-icon ${k}" aria-hidden="true"></i>`;
  const times=n=>`${Number((n/100).toFixed(2))}×`;
  let pages=[],index=0,lastJump=0;
  book.tabIndex=-1;
  function stats(){return `RTP ${config.rtp}% · Maximum ${config.max}×`;}
  function overview(){
    $('blades').textContent=`A base sword line breaks one scale and starts ${r.huntSpins} free spins. Break all three to open the Ember Vault.`;
    $('flames').textContent=`${r.fireThreshold}+ emeralds anywhere release fire. Each crown adds ${times(r.fireCrown)} to the ${times(r.fireBase)} reward.`;
  }
  function rules(client){
    const names=Ledger.names;
    const table=Object.keys(r.pays).map(k=>`<tr><th>${symbol(k)}${names[k]}</th>${r.pays[k].map(n=>`<td>${times(n)}</td>`).join('')}</tr>`).join('');
    const env=config.demo?'Recorded demo. Virtual coins have no real value and reset on reload. This library is a subset of the full game and has its own return and maximum.':client.replay?'Replay only. No balance changes.':'One play includes the entire round. Only the server determines and settles the result.';
    const a=[
      ['Relic values',`<table><thead><tr><th>Symbol</th><th>3</th><th>4</th><th>5</th></tr></thead><tbody>${table}</tbody></table>`],
      ['Scoring',`<p>Four horizontal lines. On each row, the longest run of 3–5 identical symbols from the left wins once. All values multiply your play amount. Line wins add together.</p><p>Each power applies once per spin. A key line adds ${times(r.chest)}. An orb line multiplies all line wins by ${r.orb}, including free spin boosts. A torch line adds ${times(r.ignite)} per column with a crown.</p>`],
      ['Dragon hunt',`<p>A sword line breaks one scale at most per spin. The first strike grants ${r.huntSpins} free spins. Line strength starts at 1× and changes to ${r.multipliers.slice(1).join('×, ')}× on spins after each broken scale.</p><p>${r.fireThreshold}+ emeralds anywhere on one board add ${times(r.fireBase)} plus ${times(r.fireCrown)} per crown, even without a matching row. Only line wins multiply.</p>`],
      ['Ember Vault',`<p>Break the last scale to add one free spin. Play all spins left. The final spin reveals one vault prize in addition to its other wins.</p><p class="prizes">${r.vault.map(times).join(' · ')}</p><p>No further extensions. Every round resets all three scales.</p>`],
      ['Base · 1×',`<p class="math">${stats()}</p><p>${env}</p><p>Return is a long-run average, not a prediction for this session. A win below the play amount is a net loss.</p>`],
      ['Controls',client.replay?'<p>Play starts the recording. Play again repeats it. Win shows the round total. Select it to review each spin. The speaker toggles sound. Fast-forward changes animation speed when available.</p>':`<p>Spin${client.jurisdiction.disabledSpacebar?'':' or Space'} starts one round. Tap the amount to choose a value, or use the arrows beside it. Free spins follow automatically and never start another round.</p><p>Win shows the gross round total. Tap it for details. The book opens this guide. The speaker toggles sound.${client.jurisdiction.disabledSlamstop?'':' Tap the scene to hurry an animation.'} Fast-forward changes animation speed where allowed.</p>`],
      ['Game notice',`<p>A malfunction cancels all plays and wins. A stable internet connection is required for connected play. If disconnected, reload to complete any unfinished round.</p><p>Returns reflect many rounds. Graphics are illustrative, not a physical device. In connected play, the remote game server alone settles wins, never the browser. TM and © 2026 Engine.</p>`]
    ];
    open(a,0,false);
  }
  function receipts(turns,amount,fmt){
    if(!turns.length)return;
    const ending=turns.at(-1).ending;
    const totalMarks=ending.marks;
    const gross=Ledger.scale(amount,totalMarks);
    const delta=gross-amount;
    const signedNet=(delta>0?'+':'')+fmt(delta);
    const netClass=delta>0?'is-pos':delta<0?'is-neg':'is-even';
    const lines=parts=>parts.map(p=>`<div class="j-row"><span>${p.symbol?symbol(p.symbol):''}${p.name}</span><b>${fmt(p.val)}</b></div>`).join('')||'<div class="j-empty">No match</div>';
    const spinData=turns.map(({board,result:t},i)=>{
      const start=t.next.marks-t.total;
      let through=start;
      const parts=Ledger.parts(t).map(p=>{
        const before=Ledger.scale(amount,through);through+=p.marks;
        return {name:p.name,symbol:p.symbol,val:Ledger.scale(amount,through)-before};
      });
      const spinAmt=Ledger.scale(amount,through)-Ledger.scale(amount,start);
      const spinNotes=[t.orb>1?`Orb ×${Number(t.orb)}`:'',t.damage?'Blade strike':'',t.freeAward?`+${Number(t.freeAward)} free`:''].filter(Boolean).join(' · ');
      const extra=[t.line?`${Number(t.lineMultiplier)}× lines`:'',spinNotes].filter(Boolean).join(' · ');
      return {board,t,i,items:lines(parts),spinAmt,extra,spinNotes};
    });
    const totalsHtml=`<div class="j-totals"><div class="j-stat"><span>Play amount</span><b data-total>${fmt(amount)}</b></div><div class="j-stat"><span>Total win</span><b data-total>${fmt(gross)}</b></div><div class="j-stat"><span>Round net</span><b data-total class="${netClass}">${signedNet}</b></div></div>`;
    let midHtml='';
    if(turns.length===1){
      const s=spinData[0];
      midHtml=`<div class="j-card">${s.items}${s.extra?`<div class="j-meta">${s.extra}</div>`:''}</div>`;
    }else{
      const openMarks=turns[0].result.total;
      const vaultMarks=turns.reduce((acc,x)=>acc+(x.result.vault||0),0);
      const preVaultMarks=totalMarks-vaultMarks;
      const openAmt=Ledger.scale(amount,openMarks);
      const freeAmt=Ledger.scale(amount,preVaultMarks)-openAmt;
      const vaultAmt=Ledger.scale(amount,totalMarks)-Ledger.scale(amount,preVaultMarks);
      const freeLabel=`${turns.length-1} free spins`;
      const splitRows=[
        `<div class="j-row"><span>Opening spin</span><b>${fmt(openAmt)}</b></div>`,
        `<div class="j-row"><span>${freeLabel}</span><b>${fmt(freeAmt)}</b></div>`,
        vaultMarks?`<div class="j-row is-vault"><span>Ember Vault</span><b>${fmt(vaultAmt)}</b></div>`:''
      ].join('');
      const outcome=ending.victory?'Vault opened':'Hunt ended';
      midHtml=`<div class="j-card"><div class="j-sub"><span>${outcome} · ${turns.length} spins</span><b>${times(totalMarks)}</b></div>${splitRows}</div>`;
    }
    const hasBreak=turns.some(x=>x.result.damage);
    const hasVault=turns.some(x=>x.result.vault);
    const legend=(hasBreak||hasVault)?`<div class="j-legend">${hasBreak?'<span class="j-tag is-break">Scale break</span>':''}${hasVault?'<span class="j-tag is-gift">Vault gift</span>':''}</div>`:'';
    const jumpBar=`<div class="j-foot"><div class="j-bar-head"><span>${turns.length>1?'View spin':'View board'}</span>${legend}</div><div class="j-strip" role="group" aria-label="Jump to spin">${spinData.map(({t,i,spinAmt})=>{
      const cls=['j-jump',t.damage?'is-break':'',t.vault?'is-gift':'',t.total?'is-win':''].filter(Boolean).join(' ');
      const label=[`Spin ${i+1}`,i?'free':'opening',t.damage?'scale broken':'',t.vault?'Ember Vault gift':'',spinAmt?fmt(spinAmt):'no win'].filter(Boolean).join(', ');
      return `<button type="button" class="${cls}" data-jump="${i}" aria-label="${label}">${i+1}</button>`;
    }).join('')}</div></div>`;
    const summaryPage=['Round summary',`<div class="journal j-summary">${totalsHtml}${midHtml}${jumpBar}</div>`];
    const spinPages=spinData.map(({board,t,i,items,spinAmt,spinNotes})=>{
      const hitSet=new Set();
      for(const h of t.hits)for(let c=0;c<h.n;c++)hitSet.add(h.row*5+c);
      let cells='';
      for(let row=0;row<4;row++){
        for(let col=0;col<5;col++){
          const sym=board[row][col];
          const hit=hitSet.has(row*5+col);
          cells+=`<div class="j-cell${hit?' is-hit':''}" data-symbol="${sym}" title="${Ledger.names[sym]}"><i class="glyph ${sym}" role="img" aria-label="${Ledger.names[sym]}"></i></div>`;
        }
      }
      const modeLabel=t.usedFree?'Free spin':'Opening spin';
      const head=`<div class="j-spin-bar"><button type="button" class="j-home" data-summary aria-label="Back to round summary">‹ Summary</button><div class="j-spin-meta"><span>${modeLabel}</span><span>${Number(t.lineMultiplier)}× lines</span><span>Play ${fmt(amount)}</span></div></div>`;
      const boardHtml=`<div class="j-board" role="group" aria-label="Recorded 5 by 4 board for spin ${i+1}">${cells}</div>`;
      const breakdown=`<div class="j-card j-spin-card">${items}${spinNotes?`<div class="j-meta">${spinNotes}</div>`:''}<div class="j-row j-spin-total"><span>Spin total</span><b>${fmt(spinAmt)}</b></div></div>`;
      return [`Spin ${i+1} of ${turns.length}`,`<div class="journal j-spin">${head}<div class="j-split">${boardHtml}${breakdown}</div></div>`];
    });
    open([summaryPage,...spinPages],0,true);
  }
  function render(){
    const [title,body]=pages[index];
    const p=$('paper');
    if(document.activeElement?.hasAttribute('data-jump'))lastJump=Number(document.activeElement.dataset.jump);
    const hadPaperFocus=p.contains(document.activeElement);
    $('chapter').textContent=title;
    p.innerHTML=body;
    const journal=book.classList.contains('is-receipt');
    $('pageNo').textContent=journal?(index?`${index} / ${pages.length-1}`:'Summary'):`${index+1} / ${pages.length}`;
    $('previous').disabled=$('next').disabled=pages.length===1;
    p.style.removeProperty('font-size');
    let size=parseFloat(getComputedStyle(p).fontSize);
    while(size>10 && (p.scrollHeight>p.clientHeight+1 || p.scrollWidth>p.clientWidth+1))p.style.fontSize=`${--size}px`;
    if(book.open&&hadPaperFocus){
      const target=index?p.querySelector('[data-summary]'):p.querySelector(`[data-jump="${lastJump}"]`);
      (target||book).focus({preventScroll:true});
    }
  }
  function open(list,n,isReceipt=false){
    book.classList.toggle('is-receipt',Boolean(isReceipt));
    book.setAttribute('aria-label',isReceipt?'Round journal':'Hunt guide');
    book.querySelector('.exit').setAttribute('aria-label',isReceipt?'Close journal':'Close guide');
    pages=list;index=n;lastJump=0;
    book.showModal();render();
  }
  function move(n){index=(index+pages.length+n)%pages.length;render();}
  $('paper').addEventListener('click',e=>{
    const jump=e.target.closest('[data-jump]');
    if(jump){
      const n=Number(jump.dataset.jump);
      if(Number.isInteger(n)&&n>=0&&n+1<pages.length){index=n+1;render();}
      return;
    }
    if(e.target.closest('[data-summary]')){index=0;render();}
  });
  $('previous').onclick=()=>move(-1);
  $('next').onclick=()=>move(1);
  book.querySelector('.exit').onclick=()=>book.close();
  book.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')move(-1);if(e.key==='ArrowRight')move(1);});
  addEventListener('resize',()=>{if(book.open)render();});
  return {rules,receipts,overview,stats};
})();