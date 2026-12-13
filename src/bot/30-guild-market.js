  function packageSearchPlan(item) {
    const name=typeof item?.name==='string' ? item.name.trim() : '';
    const parts=name.match(/[\p{L}\p{N}]+/gu) || [];
    const terms=parts.filter(s=>s.length>=4).sort((a,b)=>b.length-a.length);
    const match=/^(\d+)-\d+$/.exec(item?.basis||'');
    const type=match&&['1','2','3','4','5','6','8','9'].includes(match[1]) ? match[1] : '0';
    const query=terms[0] || name;
    return {query,type,optimized:!!query && (query!==name || type!=='0')};
  }
  function packageBroadPlan(item) { return {query:item.name,type:'0',optimized:false}; }
  function goldItem(el) {
    if (!el) return null;
    let rows; try { rows=JSON.parse(el.getAttribute('data-tooltip'))?.[0]; } catch { return null; }
    if (!Array.isArray(rows)) return null;
    const texts=rows.flat(Infinity).filter(x=>typeof x==='string');
    const binding=texts.find(x=>/^Vinculado al alma de:/i.test(x));
    const name=Array.isArray(rows[0]) && typeof rows[0][0]==='string' ? rows[0][0].trim() : '';
    const owner=binding?.replace(/^Vinculado al alma de:\s*/i,'').trim() || null;
    const soul=el.getAttribute('data-soulbound-to'), basis=el.getAttribute('data-basis');
    if (!name || !/^\d+-\d+$/.test(basis||'') || (binding ? !owner || !/^\d+$/.test(soul||'') : !!soul)) return null;
    const width=Number(el.getAttribute('data-measurement-x')), height=Number(el.getAttribute('data-measurement-y'));
    const level=el.getAttribute('data-level');
    if (!/^\d+$/.test(level || '') || !Number.isSafeInteger(Number(level)) || Number(level)<1 || !Number.isInteger(width) || !Number.isInteger(height) || width<1 || height<1 || width>8 || height>8) return null;
    // Los bienes de forja no se manipulan como paquetes de oro.
    if (/^(?:1[2-8])-/.test(basis) || /material de forja|bien(?:es)? de forja/i.test(name)) return null;
    const usable=/^7-\d+$/.test(basis) || (/^21-\d+$/.test(basis) && el.getAttribute('data-content-type')==='64');
    return {name,owner,soul:soul || null,basis,level:Number(level),usable,width,height};
  }
  function goldSame(a,b) { return !!a && !!b && ['name','owner','soul','basis'].every(k=>a[k]===b[k]) && (b.level==null || a.level===b.level) && (b.width==null || (a.width===b.width && a.height===b.height)); }
  // Solo alimentos identificables y sin vinculación ni reserva explícita.
  // El candidato se vuelve a validar inmediatamente antes de anunciarlo.
  function foodSaleCandidate(el) {
    if (!el || el.getAttribute('data-content-type')!=='64' || !/^7-\d+$/.test(el.getAttribute('data-basis')||'')) return null;
    if (el.getAttribute('data-soulbound-to') || el.getAttribute('data-reserved')==='true') return null;
    const hash=el.getAttribute('data-hash');
    if (!validItemHash(hash)) return null;
    let rows; try { rows=JSON.parse(el.getAttribute('data-tooltip'))?.[0]; } catch { return null; }
    if (!Array.isArray(rows) || !Array.isArray(rows[0]) || typeof rows[0][0]!=='string') return null;
    const name=rows[0][0].trim(), texts=rows.flat(Infinity).filter(x=>typeof x==='string');
    if (!name || texts.some(t=>/vinculado al alma|pergamino|receta|herramienta|material(?:es)? de forja|tintura|poci[oó]n(?:es)? de percepci[oó]n/i.test(t))) return null;
    if (!texts.some(t=>/^En uso:\s*Cura\s+[\d.\s\u00a0]+\s+punto\(s\) de vida$/i.test(t.trim()))) return null;
    return {hash,name,basis:el.getAttribute('data-basis')};
  }
  function foodSaleCapacity(limit, own) {
    if (!Number.isSafeInteger(limit) || limit<1 || limit>100 || !Number.isSafeInteger(own) || own<0) return null;
    return Math.max(0,limit-own);
  }
  // La venta conserva una referencia antes de enviar el formulario. Nunca
  // vuelve a enviar una operación cuya aceptación sea desconocida.
  function safeFoodSaleTick() {
    try {return foodSaleTick();} catch (error) {
      const tx=state.foodSaleTx;
      if (tx && ['drop','verify'].includes(tx.stage)) {tx.blocked=true;tx.retryAt=Date.now()+120000;}
      else {state.foodSaleTx=null;state.foodSaleNextAt=Date.now()+120000;}
      state.message='Venta de alimentos aplazada por '+(/^[A-Za-z]+Error$/.test(error?.name||'')?error.name:'error')+'.';log(state.message,'warn');save();return false;
    }
  }
  function foodSaleTick() {
    const now=Date.now(); let tx=state.foodSaleTx;
    const defer=(message,uncertain=false)=>{
      state.message='Venta de alimentos: '+message;
      log(state.message,'warn');
      if (uncertain && tx) {tx.blocked=true;tx.retryAt=now+120000;}
      else {state.foodSaleTx=null;state.foodSaleNextAt=now+120000;}
      save(); return false;
    };
    if (tx?.blocked) {
      if (now<(tx.retryAt||0)) return false;
      tx.blocked=false;tx.at=now;delete tx.scan;save();
    }
    if (!tx) {
      if (!BUILD_CONFIG.modules.foodSale || now<(state.foodSaleNextAt||0)) return false;
      if (mod!=='packages') {
        if (now-(state.lastNavigationAt||0)<1200) return true;
        if (!goldNav('#menue_packages','packages','Buscando alimentos para vender.')) return defer('ruta a paquetes no verificable.');
        return true;
      }
      const bag=goldBag(false);
      if (!bag) {
        state.foodSaleBagWaitAt ||= now;save();
        if (now-state.foodSaleBagWaitAt<15000) return true;
        delete state.foodSaleBagWaitAt;return defer('baúl I no verificable.');
      }
      if(state.foodSaleBagWaitAt){delete state.foodSaleBagWaitAt;save();}
      const candidates=bag.items.map(el=>({el,item:foodSaleCandidate(el)})).filter(x=>x.item && visible(x.el));
      const chosen=candidates.find(x=>candidates.filter(y=>y.item.hash===x.item.hash).length===1 && !(state.foodSaleUnknown||[]).includes(x.item.hash));
      if (!chosen) {
        if (now<(state.packageCollectAt||0)) return defer('sin alimentos disponibles; revisaré más tarde.');
        state.foodSaleCollect=true;state.packageCollectTrip=true; state.packageCollectAt=now+300000; delete state.packageScan; save();
        return packageFoodTick();
      }
      tx=state.foodSaleTx={stage:'baseline',item:chosen.item,price:500,at:now,startedAt:now};save();
    }
    if (mod!=='guildMarket') {
      if (now-(state.lastNavigationAt||0)<1200) return true;
      if (!goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"]','guildMarket','Preparando venta de alimento.')) return defer('ruta al mercado no verificable.',tx.stage==='verify');
      return true;
    }
    if (tx.stage==='baseline' || tx.stage==='verify') {
      // El servidor puede tardar en actualizar el mercado después del envío.
      if (tx.stage==='verify' && now-tx.at<10000) return true;
      if (now-goldPageOpenedAt<5000) return true;
      const info=goldOfferPage(), table=document.querySelector('#market_item_table');
      if (!info || !table) return defer('paginación del mercado no verificable.',tx.stage==='verify');
      const scan=tx.scan ||= {phase:tx.stage,pages:[],total:info.total,own:0,matching:0,fingerprints:{}};
      if (scan.phase!==tx.stage || scan.total!==info.total) return defer('el mercado cambió durante el recuento.',tx.stage==='verify');
      const expected=scan.pages.length ? scan.pages[scan.pages.length-1]+1 : 1;
      if (info.page!==expected) {
        if (!goldOfferGo(expected)) return defer('página del mercado no verificable.',tx.stage==='verify');
        return true;
      }
      const rows=[...table.querySelectorAll('tr')].slice(1);
      const fingerprint=rows.map(row=>{const c=row.cells||[];return [c[1]?.textContent.trim(),c[2]?.textContent.trim(),c[0]?.querySelector('[data-basis]')?.getAttribute('data-hash')||''].join('|');}).join('\n');
      if (fingerprint && Object.values(scan.fingerprints).includes(fingerprint)) return defer('página de mercado repetida.',tx.stage==='verify');
      if (fingerprint) scan.fingerprints[info.page]=fingerprint;
      for (const row of rows) {
        const c=row.cells||[], seller=String(c[1]?.textContent||'').trim().normalize('NFKC').toLocaleLowerCase('es');
        if (seller!==accountName.normalize('NFKC').trim().toLocaleLowerCase('es')) continue;
        scan.own++;
        const el=c[0]?.querySelector('[data-tooltip][data-basis]');let name='';
        try {name=JSON.parse(el?.getAttribute('data-tooltip'))?.[0]?.[0]?.[0]?.trim()||'';} catch {}
        if (name===tx.item.name && el?.getAttribute('data-basis')===tx.item.basis && parseGold(c[2]?.textContent)===tx.price) scan.matching++;
      }
      scan.pages.push(info.page);tx.at=now;save();
      if (info.page<info.total) {if(!goldOfferGo(info.page+1)) return defer('no se pudo abrir la página siguiente.',tx.stage==='verify');return true;}
      if (tx.stage==='verify') {
        const bag=goldBag(false);
        if (scan.matching>tx.before && bag && !bag.items.some(el=>el.getAttribute('data-hash')===tx.item.hash)) {state.foodSaleTx=null;state.foodSaleNextAt=now+5000;state.message='Alimento anunciado: '+tx.item.name+'.';log(state.message,'success');save();return false;}
        return defer('anuncio sin confirmar; no repetiré la venta.',true);
      }
      if (foodSaleCapacity(BUILD_CONFIG.foodSaleLimit,scan.own)===0) return defer('límite de anuncios alcanzado.');
      tx.before=scan.matching;tx.stage='prepare';delete tx.scan;tx.at=now;save();
    }
    if (tx.stage==='prepare') {
      const bag=goldBag(false), target=document.querySelector('#market_sell .ui-droppable');
      if (!bag || !visible(target) || target.querySelector('[data-basis]')) return defer('baúl o casilla de venta no verificables.');
      const matches=bag.items.filter(el=>foodSaleCandidate(el)?.hash===tx.item.hash);
      if (matches.length!==1 || foodSaleCandidate(matches[0])?.name!==tx.item.name) return defer('alimento no identificable de forma única.');
      tx.stage='drop';tx.at=now;save();
      if (!dragFood(matches[0],target)) return defer('no se pudo confirmar la colocación del alimento.',true);
      return true;
    }
    if (tx.stage==='drop') {
      const target=document.querySelector('#market_sell .ui-droppable'),clone=target?.querySelector('[data-tooltip][data-basis]'), form=document.querySelector('#sellForm');
      let name='';try {name=JSON.parse(clone?.getAttribute('data-tooltip'))?.[0]?.[0]?.[0]?.trim()||'';} catch {}
      if (!clone || name!==tx.item.name || clone.getAttribute('data-basis')!==tx.item.basis || !form?.querySelector('input[name="sellid"]')?.value) {
        if(now-tx.at>20000) return defer('alimento colocado sin confirmar.',true);return true;
      }
      const price=document.querySelector('#preis'),duration=document.querySelector('#dauer'),fee=document.querySelector('#marktgebuehren'),submit=form.querySelector('input[name="anbieten"]');let url;
      try {url=new URL(form.getAttribute('action'),location.href);} catch {return defer('formulario no verificable.',true);}
      if (!price || !duration || !fee || !visible(submit) || submit.disabled || url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='guildMarket' || String(form.method).toLowerCase()!=='post' || /rub[ií]|diamant|premium/i.test(submit.outerHTML)) return defer('formulario no verificable.',true);
      duration.value='3';price.value=String(tx.price);fee.textContent='';
      for(const [el,type] of [[duration,'change'],[price,'keyup']]) {const event=document.createEvent('Event');event.initEvent(type,true,false);el.dispatchEvent(event);}
      const cost=parseGold(fee.textContent),balance=goldBalance();
      if (duration.value!=='3' || !/^24\s*h/i.test(duration.selectedOptions?.[0]?.textContent||'') || price.value!==String(tx.price) || !Number.isSafeInteger(cost) || cost<=0 || !Number.isSafeInteger(balance) || balance<cost) return defer('tarifa o saldo no verificables.',true);
      tx.stage='verify';tx.at=now;tx.fee=cost;delete tx.scan;save();submit.click();return true;
    }
    return defer('etapa desconocida.',true);
  }
  function goldBalance() { return parseGold(document.querySelector('#sstat_gold_val')?.textContent); }
  function goldBag(requireFree=true) {
    const inv=document.querySelector('#inv'), bag=document.querySelector('#inventory_nav a');
    if (!inv || !visible(bag)) return null;
    if (bag.getAttribute('data-available')==='false' || (bag.getAttribute('data-bag-number') && bag.getAttribute('data-bag-number')!=='512')) return null;
    if (!bag.classList.contains('current')) { state.goldBagSwitchAt=Date.now(); state.message='Seleccionando baúl I para el oro.'; save(); bag.click(); return null; }
    if (state.goldBagSwitchAt && Date.now()-state.goldBagSwitchAt<5000) return null;
    if (state.goldBagSwitchAt) { delete state.goldBagSwitchAt; save(); }
    const items=[...inv.querySelectorAll('.ui-draggable')];
    if (items.some(x=>!validItemHash(x.getAttribute('data-hash')))) return null;
    if (items.some(x=>x.getAttribute('data-container-number') && x.getAttribute('data-container-number')!=='512')) return null;
    const snapshot={inv,items};
    return !requireFree || goldSpace(snapshot,{width:1,height:1}) ? snapshot : null;
  }
  // Las dimensiones lógicas se obtienen del layout; el rectángulo visual
  // solo convierte coordenadas, también con zoom o transformaciones CSS.
  function goldSpace(bag,item) {
    const width=item?.width ?? 1, height=item?.height ?? 1;
    if (!bag || !Number.isInteger(width) || !Number.isInteger(height) || width<1 || height<1) return false;
    const inv=bag.inv, box=inv.getBoundingClientRect();
    const cols=inv.offsetWidth/32, rows=inv.offsetHeight/32;
    if (!Number.isInteger(cols)||!Number.isInteger(rows)||cols<width||rows<height||cols>20||rows>20 || !Number.isFinite(box.width)||!Number.isFinite(box.height)||box.width<=0||box.height<=0) return false;
    const cellX=box.width/cols, cellY=box.height/rows, used=[];
    for (let row=0;row<rows;row++) { const cells=[]; for (let col=0;col<cols;col++) cells.push(false); used.push(cells); }
    for (const el of bag.items) {
      if (!visible(el)) return false;
      const w=Number(el.getAttribute('data-measurement-x')),h=Number(el.getAttribute('data-measurement-y')),rect=el.getBoundingClientRect();
      const dx=(rect.left-box.left)/cellX,dy=(rect.top-box.top)/cellY,x=Math.round(dx),y=Math.round(dy);
      if (!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx-x)>.1||Math.abs(dy-y)>.1||x<0||y<0||x+w>cols||y+h>rows) return false;
      for (let j=y;j<y+h;j++) for (let i=x;i<x+w;i++) { if (used[j][i]) return false; used[j][i]=true; }
    }
    for (let y=0;y<=rows-height;y++) for (let x=0;x<=cols-width;x++) {
      let free=true; for (let j=y;j<y+height;j++) for (let i=x;i<x+width;i++) if (used[j][i]) free=false;
      if (free) return true;
    }
    return false;
  }
  function goldFee(price) {
    const form=document.querySelector('#sellForm'), input=document.querySelector('#preis'), duration=document.querySelector('#dauer'), fee=document.querySelector('#marktgebuehren');
    if (!form || !input || !duration || !fee || !Number.isSafeInteger(price) || price<100000 || !/calcDues\(\)/.test(input.getAttribute('onkeyup')||'') || !/calcDues\(\)/.test(duration.getAttribute('onchange')||'')) return null;
    try {
      duration.value='3'; input.value=String(price); fee.textContent='';
      // MooTools puede sustituir window.Event; el método nativo del documento no depende de él.
      for (const [element,type] of [[duration,'change'],[input,'keyup']]) {
        const event=document.createEvent('Event'); event.initEvent(type,true,false); element.dispatchEvent(event);
      }
    } catch { return null; }
    const amount=parseGold(fee.textContent);
    const durationLabel=duration.selectedOptions?.[0]?.textContent?.trim() || '';
    return duration.value==='3' && /^24\s*h(?:oras?)?$/i.test(durationLabel) && input.value===String(price) && Number.isSafeInteger(amount) && amount>0 ? amount : null;
  }
  function goldNav(selector,expected,purpose) {
    const link=document.querySelector(selector); let url;
    try { url=new URL(link?.getAttribute('href'),location.href); } catch { return false; }
    if (!visible(link) || url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!==expected) return false;
    return navigation(link,purpose);
  }
  function goldPause(message) {
    if (state.goldTx) { state.goldTx.blocked=true; state.goldTx.problem=message; state.goldTx.unresolvedSince ||= Date.now(); state.goldTx.retryAt=Date.now()+60000; }
    state.message='Oro: '+message+' Volveré a comprobarlo.'; log(state.message,'warn'); save();
  }
  function goldReview(message) {
    if (state.goldTx) { state.goldTx.blocked=true; state.goldTx.manualReview=true; state.goldTx.problem=message; state.goldTx.reviewAt=Date.now()+30000; }
    state.goldEnabled=false; state.message='Oro: '+message+' Continuaré automáticamente si no se puede verificar.'; log(state.message,'warn'); save();
  }
  function goldOffers(includeIneligible=false) {
    const rows=[...document.querySelectorAll('#market_item_table tr')];
    return rows.map(row=>{
      const cells=[...(row.cells||[])], seller=cells[1]?.textContent.trim(), price=parseGold(cells[2]?.textContent), item=goldItem(cells[0]?.querySelector('[data-tooltip][data-basis]'));
      const button=row.querySelector('input[name="buy"]'), form=button?.form;
      let url; try { url=new URL(form?.getAttribute('action'),location.href); } catch { return null; }
      if (!seller || seller.normalize('NFKC').toLocaleLowerCase()===accountName.normalize('NFKC').toLocaleLowerCase() || (!includeIneligible ? !goldPriceAllowed(price) : !Number.isSafeInteger(price) || price<100000) || cells[4]?.textContent.trim()!=='1' || !item || (!includeIneligible && (item.level!==1 || item.usable)) || !visible(button) || button.disabled || button.value!=='Comprar') return null;
      const notice=form.getAttribute('data-confirm-message');
      if (url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='guildMarket' || String(form.method).toLowerCase()!=='post' || (notice!==null && (notice!=='Este objeto está vinculado al alma' || !item.owner)) || /rub[ií]|diamant|premium/i.test(button.outerHTML+' '+row.textContent)) return null;
      return {seller,price,item,button,notice};
    }).filter(Boolean).sort((a,b)=>b.price-a.price);
  }
  function goldOwnCount(item,price) {
    return [...document.querySelectorAll('#market_item_table tr')].filter(row=>{
      const cells=[...(row.cells||[])];
      return cells[1]?.textContent.trim().normalize('NFKC').toLocaleLowerCase()===accountName.normalize('NFKC').toLocaleLowerCase() && parseGold(cells[2]?.textContent)===price && /^\d{1,2}(?::\d{2})?\s*h$/i.test(cells[3]?.textContent.trim()||'') && goldSame(goldItem(cells[0]?.querySelector('[data-tooltip][data-basis]')),item) && !!row.querySelector('input[value="Cancelar"]');
    }).length;
  }
  // Solo navegación de lectura; no se guarda la URL ni el token de sesión.
  function goldOfferPage() {
    const pages=params.getAll('p'), allowed=['mod','fl','fq','f','qry','seller','s','p','sh'];
    if (allowed.some(k=>params.getAll(k).length>1) || ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(params).some(k=>!allowed.includes(k)) || params.get('mod')!=='guildMarket' || (params.get('f')||'0')!=='0' || (params.get('fq')||'-1')!=='-1' || (params.get('qry')||'')!=='' || (params.get('seller')||'')!=='') return null;
    const page=pages.length ? Number(pages[0]) : 1;
    const labels=[...(document.body?.innerText || document.body?.textContent || '').matchAll(/Página\s+(\d+)\s*\/\s*(\d+)/gi)];
    if (!Number.isSafeInteger(page) || page<1 || labels.length!==1) return null;
    const current=Number(labels[0][1]), total=Number(labels[0][2]);
    return current===page && Number.isSafeInteger(total) && total>=page && total<=100 ? {page,total} : null;
  }
  function goldOfferGo(page) {
    let url; try { url=new URL(location.href); } catch { return false; }
    if (!goldOfferPage() || !Number.isSafeInteger(page) || page<1 || page>100 || url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='guildMarket' || captcha() || !verified() || Date.now()-(state.lastNavigationAt||0)<3000) return false;
    const key=(params.get('p')||'1')+':'+page, now=Date.now();
    if (state.goldOfferNav?.key===key) {if(now-state.goldOfferNav.at<10000)return true;delete state.goldOfferNav;save();return false;}
    state.goldOfferNav={key,at:now};
    url.searchParams.delete('p'); url.searchParams.set('p',String(page));
    state.lastNavigationAt=now; state.message='Revisando página '+page+' del mercado de alianza.'; save(); location.assign(url.href); return true;
  }
  // Recuento completo antes y después de anunciar. Una página parcial nunca
  // sirve como línea base; navegar solo por enlaces del mismo mercado y filtro.
  function goldMarketScan(tx,phase) {
    const now=Date.now(), values=params.getAll('p');
    const page=values.length ? Number(values[0]) : 1;
    const allowed=['mod','fl','fq','f','qry','seller','s','p','sh'];
    if (values.length>1 || !Number.isSafeInteger(page) || page<1 || ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(params).some(k=>!allowed.includes(k)) || (params.get('f')||'0')!=='0' || (params.get('fq')||'-1')!=='-1' || (params.get('qry')||'')!=='' || (params.get('seller')||'')!=='') { goldReview('Filtro o página del mercado ambiguos.'); return false; }
    const table=document.querySelector('#market_item_table');
    if (!table || now-goldPageOpenedAt<5000) return true;
    const text=document.body?.innerText || document.body?.textContent || '';
    const pagination=[...text.matchAll(/Página\s+(\d+)\s*\/\s*(\d+)/gi)];
    if (pagination.length!==1) { goldPause('Paginación del mercado no verificable.'); return false; }
    const current=Number(pagination[0][1]),total=Number(pagination[0][2]);
    if (current!==page || !Number.isSafeInteger(total) || total<page || total>100) { goldReview('Paginación del mercado contradictoria.'); return false; }
    let scan=tx.saleScan;
    if (!scan || scan.phase!==phase) scan=tx.saleScan={phase,pages:[],count:0,fingerprints:{}};
    const go=target=>{
      const links=[...document.querySelectorAll('a[href]')];
      const link=links.find(a=>{try {const u=new URL(a.getAttribute('href'),location.href);const here=new URL(location.href);if(u.origin!==location.origin||u.pathname!=='/game/index.php'||u.searchParams.get('mod')!=='guildMarket'||u.searchParams.getAll('p').length!==1||u.searchParams.get('p')!==String(target)||((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(u.searchParams).some(k=>!allowed.includes(k)))return false;const defaults={fl:'0',fq:'-1',f:'0',qry:'',seller:'',s:''};return Object.keys(defaults).every(k=>(u.searchParams.get(k)??defaults[k])===(here.searchParams.get(k)??defaults[k]));}catch{return false;}});
      if (!visible(link)) return false;
      const key='market:'+phase+':'+page+':'+target;
      if (tx.readNav?.key===key) {if(now-tx.readNav.at<10000)return true;delete tx.readNav;save();return false;}
      tx.readNav={key,at:now};tx.at=now;state.message='Revisando página '+target+' del mercado de alianza.';save();link.click();return true;
    };
    const expected=scan.pages.length ? scan.pages.at(-1)+1 : 1;
    if (page!==expected) { if (!go(expected)) goldPause('No se pudo abrir la página necesaria del mercado.'); return true; }
    const rows=[...table.querySelectorAll('tr')].slice(1);
    const fingerprint=rows.map(row=>{const cells=row.cells||[],item=cells[0]?.querySelector('[data-tooltip][data-basis]');return [cells[1]?.textContent.trim(),cells[2]?.textContent.trim(),item?.getAttribute('data-item-id')||item?.getAttribute('data-hash')||''].join('|');}).join('\n');
    if (fingerprint && Object.values(scan.fingerprints).includes(fingerprint)) { goldReview('Página de mercado repetida; no se puede verificar el anuncio.'); return false; }
    if (fingerprint) scan.fingerprints[page]=fingerprint;
    scan.count+=goldOwnCount(tx.item,tx.price);scan.pages.push(page);
    const progressKey='market:'+phase;
    if (!tx.readProgress || tx.readProgress.key!==progressKey || page>tx.readProgress.page) {tx.readProgress={key:progressKey,page};delete tx.unresolvedSince;}
    tx.at=now;save();
    if (page<total) { if (!go(page+1)) goldPause('No se pudo abrir la siguiente página del mercado.'); return true; }
    if (phase==='baseline') {tx.ownBefore=scan.count;tx.ownCountScope='all-pages-v2';delete tx.saleScan;tx.at=now;save();return true;}
    if (scan.count>tx.ownBefore) {log('Anuncio confirmado: '+tx.price.toLocaleString('es-ES')+' durante 24 horas.','success');state.goldTx=null;state.goldSupportSweepDone=false;state.goldCheckAt=now+5000;state.message='Paquete anunciado; esperando siguiente revisión.';save();return false;}
    delete tx.saleScan; goldPause('Anuncio no confirmado tras revisar el mercado completo.'); return false;
  }
  let goldDiagnosticPhase='inicio';
  function goldTick(pendingOnly=false) {
    const now=Date.now();
    // Aplazar fallos de lectura sin bloquear otras tareas. Una transacción ya
    // iniciada mantiene el turno hasta poder comprobarla sin repetir efectos.
    if (now<(state.goldErrorRetryAt||0)) return !!state.goldTx;
    try {
      const result=goldTickImpl(pendingOnly);
      if (state.goldErrorRetryAt) {delete state.goldErrorRetryAt;save();}
      return result;
    } catch (error) {
      const kind=/^[A-Za-z]+Error$/.test(error?.name || '') ? error.name : 'Error';
      const known=['baseline','readyBuy','buy','packages','verifyBuy','transfer','market','drop','sell'];
      const stage=known.includes(state.goldTx?.stage) ? state.goldTx.stage : state.goldTx ? 'pendiente' : goldDiagnosticPhase;
      state.goldErrorRetryAt=now+60000;
      state.message='Oro aplazado ('+kind+', '+stage+'); '+(state.goldTx ? 'conservando operación pendiente.' : 'continúan las demás tareas.');
      try {log(state.message,'warn');save();} catch {}
      return !!state.goldTx;
    }
  }
  function goldTickImpl(pendingOnly=false) {
    goldDiagnosticPhase='inicio';
    const sellerBlocked=name=>[...(Array.isArray(state.blockedMarketSellers) ? state.blockedMarketSellers : []), ...(typeof BUILD_CONFIG !== 'undefined' && Array.isArray(BUILD_CONFIG.blockedMarketSellers) ? BUILD_CONFIG.blockedMarketSellers : [])].some(value=>typeof value==='string' && value.trim().normalize('NFKC').toLocaleLowerCase()===String(name||'').trim().normalize('NFKC').toLocaleLowerCase());
    const tx=state.goldTx;
    if (state.goldPreviousReview===true) { state.goldPreviousReview=false; state.message='Operación antigua de oro sin confirmar; continúo sin atribuirle un resultado.'; log(state.message,'warn'); save(); }
    goldDiagnosticPhase='saldo'; const now=Date.now(), balance=goldBalance();
    goldDiagnosticPhase='estado';
    const food=state.foodBuyTx;
    if (food && !(['baseline','readyBuy'].includes(food.stage) && (tx || (food.stage==='baseline' && Number.isFinite(food.retryAt) && now<food.retryAt)))) return false;
    // Las operaciones anteriores pueden haberse resuelto fuera del bot.
    if (state.goldPackageGuardV129!==true) {
      state.goldPackageGuardV129=true;
      if (tx) { goldReview('Operación iniciada con una versión anterior.'); return false; }
      save();
    }
    // Al actualizar, ninguna operación anterior se reanuda sin revisar.
    if (state.goldSafetyV1219!==true) {
      state.goldSafetyV1219=true;
      if (tx) { goldReview('Operación anterior a la actualización: comprueba el mercado y los paquetes.'); return false; }
      save();
    }
    if (tx?.manualReview || (tx?.blocked && tx?.unresolvedSince && now-tx.unresolvedSince>=120000)) {
      if (tx.manualReview && Number.isFinite(tx.reviewAt) && now<tx.reviewAt) return false;
      if (!Array.isArray(state.goldUnresolved)) state.goldUnresolved=[];
      if (!['baseline','readyBuy'].includes(tx.stage)) state.goldUnresolved.push({...tx,unresolvedAt:now}); state.goldTx=null; state.goldEnabled=true; state.goldCheckAt=now+60000;
      state.message='Operación de oro sin confirmar; continuaré excluyendo el objeto pendiente.'; log(state.message,'warn'); save(); return false;
    }
    if (tx?.blocked) {
      // Compatibilidad con operaciones bloqueadas por versiones anteriores.
      if (!Number.isFinite(tx.retryAt)) tx.retryAt=now;
      if (now<tx.retryAt) return false;
      tx.blocked=false; tx.at=now; delete tx.retryAt; delete tx.loadedAt;
      if (tx.stage==='drop') tx.stage='market'; // El arrastre no publica ni consume oro.
      if (tx.stage==='packages' || tx.stage==='verifyBuy') delete tx.packageScan; // Volver a comprobar la primera página.
      state.goldEnabled=true; state.message='Revisando la operación de oro pendiente.'; log(state.message); save();
    }
    // La casilla del generador controla el módulo; no existe una segunda activación.
    if (!tx && pendingOnly) return false;
    if (tx && (!Number.isFinite(tx.at) || now-tx.at>60000)) { goldPause('Operación sin confirmar.'); return false; }
    if (!tx) {
      if (!Number.isSafeInteger(balance) || balance<=200000 || now<(state.goldCheckAt||0)) return false;
      if (mod!=='guildMarket') {
        const link=document.querySelector('#gca_shortcuts_bar a[href*="mod=guildMarket"]');
        if (!visible(link)) { state.goldCheckAt=now+60000; save(); return false; }
        if (now-(state.lastNavigationAt||0)<3000) return true;
        if (!goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"]','guildMarket','Revisando paquetes de oro de la alianza.')) { state.goldCheckAt=now+15000; save(); return false; }
        return true;
      }
      if (now-goldPageOpenedAt<5000) { state.message='Esperando a que cargue el baúl I y el mercado.'; save(); return true; }
      goldDiagnosticPhase='paginación'; const marketPage=goldOfferPage();
      if (!marketPage) { state.goldOfferScanPage=1; state.goldCheckAt=now+60000; state.message='Paginación del mercado no verificable; revisaré más tarde.'; save(); return false; }
      const scanPage=Number.isSafeInteger(state.goldOfferScanPage) && state.goldOfferScanPage>=1 && state.goldOfferScanPage<=marketPage.total ? state.goldOfferScanPage : 1;
      if (marketPage.page!==scanPage) { if (!goldOfferGo(scanPage)) return false; return true; }
      goldDiagnosticPhase='baúl'; const availableBag=goldBag();
      if (!availableBag) {
        if (state.goldBagSwitchAt && now-state.goldBagSwitchAt<5000) return true;
        state.goldCheckAt=now+60000; state.message='Baúl I sin espacio verificable; revisaré el oro más tarde.'; save(); return false;
      }
      goldDiagnosticPhase='ofertas'; let chosen=null, fee=null;
      // La geometría del baúl no cambia durante esta lectura síncrona.
      // El juego puede sustituir globales del navegador. Evitar Map del ámbito de página.
      const spaceBySize=Object.create(null), feeByPrice=Object.create(null);
      state.goldSkippedOffers=(Array.isArray(state.goldSkippedOffers)?state.goldSkippedOffers:[]).filter(x=>Number.isFinite(x.until) && x.until>now);
      for (const offer of goldOffers()) {
        if (sellerBlocked(offer.seller)) continue;
        const offerEl=offer.button?.closest?.('tr')?.querySelector('[data-tooltip][data-basis]');
        if (state.goldSkippedOffers.some(x=>x.id===offerEl?.getAttribute('data-item-id') && x.hash===offerEl?.getAttribute('data-hash'))) continue;
        const size=offer.item.width+'x'+offer.item.height;
        if (!(size in spaceBySize)) spaceBySize[size]=goldSpace(availableBag,offer.item);
        if (!spaceBySize[size]) continue;
        if (Array.isArray(state.goldUnresolved) && state.goldUnresolved.some(x=>!['baseline','readyBuy'].includes(x.stage) && goldSame(x.item,offer.item))) continue;
        if (balance-offer.price<100000) continue;
        if (!(offer.price in feeByPrice)) feeByPrice[offer.price]=goldFee(offer.price);
        const cost=feeByPrice[offer.price];
        if (cost!==null && balance-offer.price-cost>=100000) { chosen=offer; fee=cost; break; }
      }
      if (!chosen) {
        if (marketPage.page<marketPage.total) { state.goldOfferScanPage=marketPage.page+1; save(); if (goldOfferGo(state.goldOfferScanPage)) return true; return false; }
        state.goldOfferScanPage=1; state.goldCheckAt=now+60000; state.message='Sin oferta de oro verificable que respete la reserva.'; save(); return false;
      }
      const offerElement=chosen.button.closest('tr')?.querySelector('[data-tooltip][data-basis]');
      const t={stage:'baseline',at:now,price:chosen.price,fee,item:chosen.item,seller:chosen.seller,offerPage:marketPage.page,offerSort:params.get('s')||'',offerFl:params.get('fl')||'0',offerHash:offerElement?.getAttribute('data-hash'),offerId:offerElement?.getAttribute('data-item-id')};
      if (!validItemHash(t.offerHash)||!/^\d+$/.test(t.offerId||'')) {state.goldCheckAt=now+60000;save();return false;}
      state.goldTx=t; state.message='Comprobando paquetes antes de comprar.'; save(); return true;
    }
    if (tx.stage==='readyBuy') {
      if (mod!=='guildMarket') { goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"]','guildMarket','Volviendo a la oferta comprobada.'); return true; }
      if (now-goldPageOpenedAt<5000) return true;
      if (tx.offerPage) { const page=goldOfferPage(); if (!page || tx.offerPage>page.total || (params.get('s')||'')!==tx.offerSort || (params.get('fl')||'0')!==tx.offerFl) {state.goldTx=null;state.goldCheckAt=now+60000;state.message='Página de oferta no verificable; compra cancelada.';save();return false;} if (page.page!==tx.offerPage) { if (!goldOfferGo(tx.offerPage)) return false; return true; } }
      const candidates=goldOffers().filter(o=>{const e=o.button.closest('tr')?.querySelector('[data-tooltip][data-basis]');return !sellerBlocked(o.seller) && o.price===tx.price && o.seller===tx.seller && goldSame(o.item,tx.item) && /^\d+$/.test(tx.offerId||'') && e?.getAttribute('data-item-id')===tx.offerId && e?.getAttribute('data-hash')===tx.offerHash;});
      const availableBag=goldBag(),fee=goldFee(tx.price);
      if (!availableBag && state.goldBagSwitchAt && now-state.goldBagSwitchAt<5000) return true;
      if(candidates.length!==1 || !availableBag || !goldSpace(availableBag,tx.item) || fee===null || !Number.isSafeInteger(balance) || balance-tx.price-fee<100000) {state.goldTx=null;state.goldCheckAt=now+60000;state.message='Oferta o reserva cambiaron antes de comprar.';save();return false;}
      const chosen=candidates[0],t=tx;
      t.stage='buy';t.at=now;t.balanceBefore=balance;t.confirmed=!chosen.notice;state.message='Comprando paquete de '+t.price.toLocaleString('es-ES')+' de '+t.seller+'.';log(state.message,'action');save();
      const original=window.confirm;
      if (typeof original!=='function') { goldPause('Confirmación nativa no disponible; compra no iniciada.'); return false; }
      try {
        window.confirm=message=>{
          if (t.item.owner && !t.confirmed && /^Este objeto está vinculado al alma\s+¿Realmente quieres comprar este objeto\?$/.test(String(message).trim())) { t.confirmed=true; save(); return true; }
          t.rejected=true; save(); return false;
        };
        chosen.button.click();
      } catch { goldPause('Compra interrumpida; resultado desconocido. Revisa el mercado.'); return false; }
      finally { window.confirm=original; }
      if (t.rejected) { goldPause('Aviso de compra desconocido; operación detenida.'); return false; }
      return true;
    }
    if (tx.stage==='buy') {
      if(mod==='guildMarket' && (now-goldPageOpenedAt<5000 || now-tx.at<5000)) return true;
      let marketComparable=mod==='guildMarket';
      if (marketComparable && tx.offerPage) { const page=goldOfferPage(); if (!page || tx.offerPage>page.total || (params.get('s')||'')!==tx.offerSort || (params.get('fl')||'0')!==tx.offerFl) marketComparable=false; else if (page.page!==tx.offerPage) { if (!goldOfferGo(tx.offerPage)) return false; return true; } }
      const offerStillPresent=marketComparable && goldOffers(true).some(o=>{const e=o.button.closest('tr')?.querySelector('[data-tooltip][data-basis]');return o.price===tx.price && o.seller===tx.seller && goldSame(o.item,tx.item) && e?.getAttribute('data-item-id')===tx.offerId && e?.getAttribute('data-hash')===tx.offerHash;});
      if (marketComparable && now-goldPageOpenedAt>=5000 && /^\d+$/.test(tx.offerId||'') && !offerStillPresent && tx.baselineEmpty===true && tx.confirmed && !tx.rejected && Number.isSafeInteger(tx.balanceBefore) && balance===tx.balanceBefore-tx.price) {
        tx.stage='packages';tx.at=now;delete tx.packageScan;delete tx.loadedAt;save();return true;
      }
      if (!offerStillPresent && now-tx.at>=5000 && /^\d+$/.test(tx.offerId||'') && tx.baselineEmpty===true && tx.confirmed && !tx.rejected) {
        tx.stage='verifyBuy';tx.at=now;delete tx.packageScan;delete tx.loadedAt;
        state.message='Comprobando automáticamente la compra en paquetes.';save();return true;
      }
      if (offerStillPresent && now-tx.at>=10000 && now-(tx.buyRefreshAt||0)>=30000) {
        tx.buyRefreshAt=now;save();
        if (goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"]','guildMarket','Actualizando mercado para comprobar la compra.')) return true;
        delete tx.buyRefreshAt;save();
      }
      state.message='Compra incierta; no repetiré la operación.'; save(); return false;
    }
    if (tx.stage==='packages' || tx.stage==='baseline' || tx.stage==='verifyBuy') {
      if (mod!=='packages') { goldNav('#menue_packages','packages','Abriendo paquetes de la alianza.'); return true; }
      if (!tx.item?.name) { goldPause('Falta el nombre del objeto pendiente.'); return false; }
      if (!tx.packageFilter) {tx.packageFilter=packageSearchPlan(tx.item);delete tx.packageScan;delete tx.loadedAt;save();}
      const packageFilter=tx.packageFilter;
      const bag=goldBag(), packages=document.querySelector('#packages');
      if (!bag || !packages) { state.message='Esperando baúl I y paquetes.'; save(); return true; }
      if (!goldSpace(bag,tx.item)) { goldPause('No hay espacio verificable para el objeto en el baúl I.'); return false; }
      if (params.get('f')!==packageFilter.type || params.get('fq')!=='-1' || params.get('qry')!==packageFilter.query) {
        if (tx.searchRequestedAt) { if (now-tx.searchRequestedAt<10000) return true; delete tx.searchRequestedAt; goldPause('Búsqueda de paquetes sin respuesta.'); return false; }
        const form=document.querySelector('#pf'), input=form?.querySelector('input[name="qry"]'), filter=form?.querySelector('select[name="f"]'), quality=form?.querySelector('select[name="fq"]'), submit=form?.querySelector('[type="submit"]'); let u;
        try { u=new URL(form.getAttribute('action'),location.href); } catch { goldPause('Buscador de paquetes no verificable.'); return false; }
        if (u.origin!==location.origin || u.pathname!=='/game/index.php' || u.searchParams.get('mod')!=='packages' || u.searchParams.get('submod')!=='search' || String(form.method).toLowerCase()!=='post' || !input || !filter || !quality || !visible(submit) || submit.disabled || !tx.item?.name) { goldPause('Buscador de paquetes no verificable.'); return false; }
        input.value=packageFilter.query; filter.value=packageFilter.type; quality.value='-1'; if (filter.value!==packageFilter.type || quality.value!=='-1') { goldPause('Filtro de paquetes no verificable.'); return false; }
        tx.searchRequestedAt=now; tx.loadedAt=0; tx.at=now; state.message='Buscando el objeto de oro por nombre.'; save(); submit.click(); return true;
      }
      if (tx.searchRequestedAt) {delete tx.searchRequestedAt;save();}
      if (!tx.loadedAt) { tx.loadedAt=now; save(); return true; }
      if (now-tx.loadedAt<5000) return true;
      const pageValues=params.getAll('page');
      if (pageValues.length>1 || (pageValues.length===1 && !/^[1-9]\d*$/.test(pageValues[0]))) { if (tx.stage==='verifyBuy') goldPause('Paginación de paquetes ambigua.'); else goldReview('Paginación de paquetes ambigua.'); return false; }
      const listed=[...packages.querySelectorAll('.ui-draggable[data-tooltip][data-hash]')].filter(visible);
      // El filtro del juego puede incluir otros nombres. Nunca tratar esa inclusión
      // como identidad: comparar los datos completos y el origen de cada objeto.
      const matches=listed.filter(el=>goldSame(goldItem(el),tx.item) && /\bMercado\b/i.test(el.closest('.packageItem')?.textContent||''));
      // Una coincidencia previa ya descarta la compra: no hace falta recorrer
      // las páginas restantes para demostrar que la línea base no está vacía.
      if (tx.stage==='baseline' && matches.length) {
        if (tx.offerId && tx.offerHash) { state.goldSkippedOffers=(Array.isArray(state.goldSkippedOffers)?state.goldSkippedOffers:[]).filter(x=>x.until>now); state.goldSkippedOffers.push({id:tx.offerId,hash:tx.offerHash,until:now+300000}); }
        state.goldTx=null;state.goldCheckAt=now+5000;state.message='Ya existe un paquete igual; buscaré otra oferta.';save();return false;
      }
      if (!matches.length && /^\s*No hay paquetes\s*$/i.test(packages.textContent || '') && (params.get('page')||'1')==='1') {
        if(packageFilter.optimized){tx.packageFilter=packageBroadPlan(tx.item);delete tx.packageScan;delete tx.loadedAt;tx.at=now;save();return true;}
        if(tx.stage==='baseline'){tx.baselineEmpty=true;tx.baselineScope='recent-two-pages';tx.baselineTruncated=false;tx.stage='readyBuy';tx.at=now;delete tx.packageScan;delete tx.loadedAt;save();return true;}
        if(tx.stage==='verifyBuy'){goldPause('Compra aún sin paquete verificable; volveré a comprobarla sin repetir.');return false;}
        if (!Array.isArray(state.goldUnresolved)) state.goldUnresolved=[];
        state.goldUnresolved.push({...tx,unresolvedAt:now}); state.goldTx=null; state.goldCheckAt=now+60000;
        state.message='Objeto anterior ausente en la búsqueda; operación archivada sin confirmar. Se excluyen objetos iguales.'; log(state.message,'warn'); save(); return false;
      }
      const page=Number(pageValues[0] || '1');
      const scan=tx.packageScan || (tx.packageScan={pages:[],matches:[],complete:false});
      const fingerprint=listed.map(el=>el.getAttribute('data-hash')).filter(validItemHash).sort().join('|');
      if (!scan.fingerprints) scan.fingerprints={};
      if (fingerprint && Object.entries(scan.fingerprints).some(([p,value])=>Number(p)!==page && value===fingerprint)) { if (tx.stage==='verifyBuy') goldPause('La misma página de paquetes se ha repetido.'); else goldReview('La misma página de paquetes se ha repetido.'); return false; }
      if (fingerprint) scan.fingerprints[page]=fingerprint;
      const goPage=number=>{
        let u; try { u=new URL(location.href); } catch { return false; }
        if (u.origin!==location.origin || u.pathname!=='/game/index.php' || u.searchParams.get('mod')!=='packages' || u.searchParams.get('f')!==packageFilter.type || u.searchParams.get('fq')!=='-1' || u.searchParams.get('qry')!==packageFilter.query || ((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(u.searchParams).some(k=>!['mod','f','fq','qry','sh','page'].includes(k)) || !Number.isSafeInteger(number) || number<1 || number>2) return false;
        const key='packages:'+tx.stage+':'+packageFilter.type+':'+packageFilter.query+':'+(params.get('page')||'1')+':'+number;
        if (tx.readNav?.key===key) {if(Date.now()-tx.readNav.at<10000)return true;delete tx.readNav;save();return false;}
        tx.readNav={key,at:Date.now()}; u.searchParams.delete('page'); u.searchParams.set('page',String(number)); tx.loadedAt=0; tx.at=Date.now(); state.message='Revisando página '+number+' de paquetes de oro.'; save(); location.assign(u.href); return true;
      };
      if (!Number.isSafeInteger(page) || page<1) { goldPause('Página de paquetes no verificable.'); return false; }
      if (page>2 || scan.pages.some(n=>n>2)) {tx.packageScan={pages:[],matches:[],complete:false};delete tx.readNav;if(!goPage(1))goldPause('No se pudo volver a los paquetes recientes.');return true;}
      if (!scan.complete) {
        const expected=scan.pages.length ? scan.pages.at(-1)+1 : 1;
        if (page!==expected) { if (!goPage(expected)) goldPause('No se pudo abrir la página necesaria de paquetes.'); return true; }
        const progressKey='packages:'+tx.stage+':'+packageFilter.type+':'+packageFilter.query;
        if (!tx.readProgress || tx.readProgress.key!==progressKey || page>tx.readProgress.page) {tx.readProgress={key:progressKey,page};delete tx.unresolvedSince;}
        for (const match of matches) { const hash=match.getAttribute('data-hash'); if (!validItemHash(hash) || scan.matches.some(x=>x.hash===hash)) { goldPause('Identificadores de paquetes ambiguos.'); return false; } scan.matches.push({hash,page}); }
        scan.pages.push(page); save();
        if (tx.stage==='baseline' && scan.matches.length) {state.goldTx=null;state.goldCheckAt=now+60000;state.message='Ya existe un paquete igual; omito esta oferta.';save();return false;}
        const next=document.querySelector('.paging_right_step');
        // Orden reciente primero: una coincidencia única en esta página tiene
        // prioridad. No recorrer páginas antiguas para elegir otra pieza igual.
        if (tx.stage!=='baseline' && scan.matches.length>1) {goldPause('Varios objetos recientes coinciden; no puedo identificar uno con seguridad.');return false;}
        if (visible(next) && page<2 && (tx.stage==='baseline' || scan.matches.length===0)) { if (!goPage(page+1)) { goldPause('No se pudo revisar la segunda página de paquetes.'); return false; } return true; }
        if (scan.matches.length===0 && packageFilter.optimized){tx.packageFilter=packageBroadPlan(tx.item);delete tx.packageScan;delete tx.loadedAt;tx.at=now;save();return true;}
        if(tx.stage==='baseline') {
          if(scan.matches.length){state.goldTx=null;state.goldCheckAt=now+60000;state.message='Ya existe un paquete igual; omito esta oferta.';save();return false;}
          tx.baselineEmpty=true;tx.baselineScope='recent-two-pages';tx.baselineTruncated=page===2&&visible(next);tx.stage='readyBuy';tx.at=now;delete tx.packageScan;delete tx.loadedAt;save();return true;
        }
        if (scan.matches.length!==1) { if (tx.stage==='verifyBuy') goldPause('Compra aún sin paquete único verificable; volveré a comprobarla sin repetir.'); else goldReview('Objeto comprado aún no identificable de forma única en paquetes.'); return false; }
        scan.complete=true; save();
      }
      if (tx.stage==='verifyBuy') { if(tx.baselineTruncated===true){goldPause('Compra incierta: la referencia previa solo cubrió dos páginas.');return false;} tx.stage='packages';tx.at=now;log('Compra confirmada por paquete reciente único tras búsqueda previa.','success');save(); }
      const found=scan.matches[0];
      if (page!==found.page) { if (!goPage(found.page)) goldPause('No se pudo volver al objeto de oro.'); return true; }
      const item=matches.find(x=>x.getAttribute('data-hash')===found.hash), hash=found.hash;
      if (matches.length!==1 || !item || !item.hasAttribute('data-gca-flag_double-click-event')) { goldPause('Objeto comprado cambió durante la búsqueda.'); return false; }
      // El identificador del juego es opaco y puede contener "!". Solo se compara
      // como atributo, nunca se interpola en un selector ni se guarda una URL.
      if (typeof hash!=='string' || !hash || hash.length>256 || /[\x00-\x1f\x7f]/.test(hash) || bag.items.some(x=>goldSame(goldItem(x),tx.item))) { goldPause('Objeto o baúl ambiguo antes del traslado.'); return false; }
      tx.stage='transfer'; tx.hash=hash; tx.at=now; state.message='Trasladando el objeto de oro al baúl I.'; log(state.message,'action'); save();
      item.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,view:window})); return true;
    }
    if (tx.stage==='transfer') {
      if (mod!=='packages') { goldNav('#menue_packages','packages','Comprobando el traslado pendiente.'); return true; }
      const bag=goldBag(false); if (!bag) return true;
      const matches=bag.items.filter(x=>x.getAttribute('data-hash')===tx.hash && goldSame(goldItem(x),tx.item));
      const still=document.querySelector('#packages')?.querySelectorAll('.ui-draggable[data-hash]');
      if (matches.length!==1 || !still || [...still].some(x=>x.getAttribute('data-hash')===tx.hash)) { state.message='Esperando confirmación del traslado al baúl I.'; save(); return true; }
      tx.stage='market'; tx.at=now; delete tx.unresolvedSince; log('Objeto recibido en baúl I.','success'); save();
    }
    if (tx.stage==='market') {
      if (mod!=='guildMarket') { goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"]','guildMarket','Preparando la venta a 24 horas.'); return true; }
      if (tx.ownCountScope!=='all-pages-v2') return goldMarketScan(tx,'baseline');
      const bag=goldBag(false), target=document.querySelector('#market_sell .ui-droppable');
      const items=bag?.items.filter(x=>x.getAttribute('data-hash')===tx.hash && goldSame(goldItem(x),tx.item)) || [];
      if (!bag || items.length!==1 || !visible(target)) { goldPause('Objeto o casilla de venta no verificable.'); return false; }
      tx.stage='drop'; tx.at=now; state.message='Colocando el objeto en el formulario de venta.'; log(state.message,'action'); save();
      if (!dragFood(items[0],target)) goldPause('No se pudo preparar el arrastre al mercado.');
      return true;
    }
    if (tx.stage==='drop') {
      if (mod!=='guildMarket') { tx.stage='market'; save(); return true; }
      const clone=document.querySelector('#market_sell .ui-droppable [data-tooltip][data-basis]'), form=document.querySelector('#sellForm'), sellid=form?.querySelector('input[name="sellid"]');
      if (!clone || !sellid?.value || !goldSame(goldItem(clone),tx.item)) { state.message='Esperando confirmación del objeto en el mercado.'; save(); return true; }
      const fee=goldFee(tx.price), submit=form.querySelector('input[name="anbieten"]'); let url;
      try { url=new URL(form.getAttribute('action'),location.href); } catch { goldPause('Formulario de venta no verificable.'); return false; }
      if (url.origin!==location.origin || url.pathname!=='/game/index.php' || url.searchParams.get('mod')!=='guildMarket' || String(form.method).toLowerCase()!=='post' || !visible(submit) || submit.disabled || /rub[ií]|diamant|premium/i.test(submit.outerHTML) || !Number.isSafeInteger(balance) || fee===null || balance-fee<100000) { goldPause('No se pudo verificar la tarifa de 24 horas o la reserva.'); return false; }
      tx.stage='sell'; tx.at=now; tx.sellBalance=balance; tx.fee=fee; state.message='Anunciando por '+tx.price.toLocaleString('es-ES')+' durante 24 horas.'; log(state.message,'action'); save(); submit.click(); return true;
    }
    if (tx.stage==='sell') {
      if (mod!=='guildMarket') { goldNav('#gca_shortcuts_bar a[href*="mod=guildMarket"]','guildMarket','Comprobando el anuncio pendiente.'); return true; }
      if (tx.ownCountScope!=='all-pages-v2' || !Number.isSafeInteger(tx.ownBefore)) { goldReview('Venta anterior sin referencia completa del mercado; revisa el anuncio antes de continuar.'); return false; }
      return goldMarketScan(tx,'verify');
    }
    goldPause('Estado de oro no reconocido.'); return false;
  }

  // Fundición: cada efecto queda registrado antes de ejecutarse. Si no se
  // confirma, el módulo queda bloqueado sin repetir la acción.
  const smeltNames={crystal:['Servius','Manius','Gaius','Belisarius','Titus','Quintus','Pontius','Tellus','Marcellus','Titanius','Dexterus','Valerius','Constantius','Amulius'],stamina:['Sentarions','Fernabasts','Tantus','Korks','Leandronimus','Barbekuus','Stoybaers','Decimus','Anchorons','Appius','Trafans','Ichorus','Opiehnzas'],scrolls:['Gaius','Uróthiens','Táliths','Sebastianus','Servius','Manius','Belisarius','Titus','Quintus','Pontius','Tellus','Marcellus','Titanius','Dexterus','Valerius','Constantius','Amulius','Sentarions','Ichorus','Decimus','Appius']};
  function smeltItem(el, requireSource=true) {
    if (!el || !visible(el)) return null;
    if (el.getAttribute('data-reserved')==='true') return null;
    const basis=el.getAttribute('data-basis'), match=/^(\d+)-\d+$/.exec(basis || ''), type=Number(match?.[1]);
    // Tipos fundibles en Fundición: armas (1), escudos (2), armaduras (3), cascos (4), guantes (5) y zapatos (8).
    // Se excluyen anillos (6) y amuletos (9) porque la fundición no los admite y bloquearían el arrastre.
    if (!match || ![1,2,3,4,5,8].includes(type)) return null;
    const q=el.getAttribute('data-quality');
    if (['2','3','4','-1'].includes(q) || ['item-i-purple','item-i-orange','item-i-red','item-i-white'].some(c=>el.classList.contains(c))) return null;
    let tip, name, color='';
    try { tip=JSON.parse(el.getAttribute('data-tooltip'))?.[0]?.[0]; name=tip?.[0]; color=String(tip?.[1]||''); } catch { return null; }
    const green=(el.classList.contains('item-i-green') || /lime|#00ff00/i.test(color)) && (q===null||q==='0');
    const blue=(el.classList.contains('item-i-blue') || q==='1') && (q===null||q==='1');
    if (green===blue || (green && el.classList.contains('item-i-blue')) || (blue && el.classList.contains('item-i-green'))) return null;
    const hash=el.getAttribute('data-hash'),width=Number(el.getAttribute('data-measurement-x')),height=Number(el.getAttribute('data-measurement-y'));
    if (typeof name!=='string' || !name.trim() || /\b(?:antonius|lucius)\b/i.test(name) || !validItemHash(hash) || !Number.isInteger(width) || !Number.isInteger(height) || width<1 || height<1) return null;
    const source=(el.closest?.('.packageItem')?.textContent || el.parentElement?.parentElement?.textContent || '').trim();
    if (requireSource && !/^(?:Expedición|Mazmorra|Jefe de la Mazmorra|Subasta|Misión|Recompensa de la misión|Arena|Evento)\b/i.test(source)) return null;
    return {el,hash,name:name.trim(),basis,width,height,quality:green?'green':'blue'};
  }
  function smeltNav(selector, expected, submod, message) {
    const links=[...document.querySelectorAll(selector)].filter(visible);
    for (const link of links) { try { const u=new URL(link.getAttribute('href'),location.href); if (u.origin===location.origin && u.pathname==='/game/index.php' && u.searchParams.get('mod')===expected && (!submod || u.searchParams.get('submod')===submod) && !u.searchParams.has('action')) return navigation(link,message); } catch {} }
    return false;
  }
  function smeltBlock(message) { if (state.smeltTx) {state.smeltTx.blocked=true;state.smeltTx.problem=message;} state.message='Fundición: '+message;log(state.message,'warn');save(); }
  function smeltDone(message, delayMs=120000) { state.smeltTx=null;state.smeltNextAt=Date.now()+delayMs;state.message=message;log(message);save(); }
  function smeltingTick() {
    const now=Date.now();
    if (state.repairTx) return false;
    if (!BUILD_CONFIG.modules.smelting && !state.smeltTx) return false;
    let tx=state.smeltTx;
    // Solo se reinician lecturas/navegación: ninguna de estas etapas envía
    // traslados, pagos ni recogidas de materiales.
    const readOnlyStage=()=>['forge','packages','search'].includes(tx?.stage);
    if (tx?.blocked) {
      // Un fallo de vista previa ocurre antes de registrar o pulsar el pago.
      // Volver a comprobar el mismo objeto; nunca reiniciar un pago incierto.
      if (tx.stage==='place' && tx.problem==='Coste, saldo o vista previa no verificables.') {
        if (now<(tx.retryAt || (tx.at+120000))) return false;
        tx.blocked=false; tx.recheckPlace=true; tx.at=now; delete tx.problem; save();
      } else {
      if (tx.problem!=='Operación sin confirmar; revisión necesaria.' || !readOnlyStage()) return false;
      tx.blocked=false;delete tx.problem;delete tx.pages;
      if (tx.stage==='search') tx.stage='packages';
      tx.at=now;state.message='Reanudando lectura de fundición pendiente.';log(state.message);save();
      }
    }
    if (!tx) { if (now<(state.smeltNextAt||0)) return false; tx=state.smeltTx={stage:'forge',at:now};save(); }
    if (!Number.isFinite(tx.at)) {smeltBlock('Fecha de operación no verificable.');return false;}
    if (now-tx.at>90000 && readOnlyStage()) {
      if (tx.stage==='search') {tx.stage='packages';delete tx.pages;}
      tx.at=now;state.message='Reanudando lectura de fundición pendiente.';save();
    }
    if (now-tx.at>90000) {smeltBlock('Operación sin confirmar; revisión necesaria.');return false;}
    if (tx.stage==='forge' || tx.stage==='save' || tx.stage==='place' || tx.stage==='rent') {
      if (mod!=='forge' || sub!=='smeltery') {
        if (smeltNav('#mainmenu a[href*="submod=smeltery"],#mainnav a[href*="submod=smeltery"]','forge','smeltery','Abriendo fundición.')) return true;
        if (smeltNav('#mainmenu a.submenuswitch[href*="submod=city"]','map','city','Abriendo ciudad para fundición.')) return true;
        return true;
      }
      const slots=[...document.querySelectorAll('#forge_nav > div')], active=slots.findIndex(e=>e.classList.contains('tabActive'));
      if (slots.length!==6 || active<0) {smeltBlock('Huecos no reconocidos.');return false;}
      if (tx.stage==='rent') {
        const selectedBag=document.querySelector('#inventory_nav a.current');
        if (active===tx.slot && slots[active].classList.contains('forge_crafting') && document.querySelector('#inv') && selectedBag?.getAttribute('data-bag-number')==='513' && !inventoryItemByHash(tx.hash)) {smeltDone('Fundición iniciada: '+tx.name+'.',3000);return true;}
        if (now-tx.actionAt>20000) {smeltBlock('Inicio de fundición sin confirmar; no repetiré el pago.');return false;} return true;
      }
      if (tx.stage==='save') {
        if (active===tx.slot && slots[active].classList.contains('forge_closed')) {tx.stage='forge';tx.at=now;save();return true;}
        if (now-tx.actionAt>20000) {smeltBlock('Recogida de recursos sin confirmar.');return false;} return true;
      }
      if (tx.stage==='forge') {
        const finished=slots.findIndex(e=>e.classList.contains('forge_finished-succeeded'));
        if (finished>=0) {
          if (active!==finished) {slots[finished].click();return true;}
          const button=document.querySelector('#slot-finished-succeeded #forge_horreum');
          if (!visible(button) || button.textContent.trim()!=='Guardar recursos') {smeltBlock('Control de recogida no reconocido.');return false;}
          tx.stage='save';tx.slot=active;tx.actionAt=now;tx.at=now;save();button.click();return true;
        }
        const free=slots.findIndex(e=>e.classList.contains('forge_closed'));
        if (free<0) {smeltDone('Sin huecos libres; continúo la rutina.');return true;}
        tx.slot=free;tx.stage='packages';tx.at=now;save();return true;
      }
      if (tx.stage==='place') {
        const bag=document.querySelector('#inventory_nav a[data-bag-number="513"]'), inv=document.querySelector('#inv');
        if (!visible(bag)||bag.getAttribute('data-available')!=='true'||!inv) {smeltBlock('Baúl II no verificable.');return false;}
        if (!bag.classList.contains('current')) {tx.bagSwitchAt=now;save();bag.click();return true;}
        const invItems=[...(inv.querySelectorAll?.('.ui-draggable') || [])];
        if (invItems.some(e=>e.getAttribute('data-container-number') && e.getAttribute('data-container-number')!=='513')) {
          if (now-(tx.bagSwitchAt||tx.at)<12000) return true;
          smeltBlock('Baúl II no terminó de cargar.');return false;
        }
        if (!slots[tx.slot]?.classList.contains('forge_closed')) {smeltBlock('El hueco cambió antes de fundir.');return false;}
        if (active!==tx.slot) {tx.slotSwitchAt=now;save();slots[tx.slot].click();return true;}
        const target=document.querySelector('#slot-closed #itembox'), item=inventoryItemByHash(tx.hash), displayed=target?.querySelector('[data-hash]');
        if (tx.recheckPlace) {
          const safe=smeltItem(item,false);
          if (!visible(target) || !safe || safe.name!==tx.name || safe.basis!==tx.basis || safe.quality!==tx.quality || (displayed && displayed.getAttribute('data-hash')!==tx.hash) || (!displayed && target.querySelector('[data-basis]'))) {
            tx.retryAt=now+120000; delete tx.recheckPlace;
            smeltBlock('Coste, saldo o vista previa no verificables.');return false;
          }
          // Si la vista previa desapareció al navegar, solo repetir el arrastre
          // tras confirmar que el objeto sigue en el baúl y el hueco está vacío.
          if (!displayed) delete tx.dragAt;
          else tx.dragAt=now;
          delete tx.recheckPlace; delete tx.retryAt; save();
        }
        if (!tx.dragAt) {
          const safe=smeltItem(item,false);
          if (!safe || safe.name!==tx.name || safe.basis!==tx.basis || safe.quality!==tx.quality || !visible(target) || target.querySelector('[data-basis]')) {
            if (now-(tx.bagSwitchAt||tx.slotSwitchAt||tx.at)<12000) return true;
            smeltBlock('Objeto o hueco no verificable antes del arrastre.');return false;
          }
          tx.dragAt=now;tx.at=now;save();if(!dragFood(item,target)) smeltBlock('Arrastre no disponible.');return true;
        }
        if (!displayed || displayed.getAttribute('data-hash')!==tx.hash) {if(now-tx.dragAt>20000) smeltBlock('Arrastre a fundición sin confirmar.');return true;}
        const rent=document.querySelector('#slot-closed [data-rent="2"]'),goldIcon=rent?.querySelector('.icon_gold'),cost=parseGold(rent?.textContent),balance=goldBalance();
        const itemName=document.querySelector('#forge_item_name')?.textContent || '';
        if (!visible(rent)||!goldIcon||rent.querySelector('.icon_rubies')||!Number.isSafeInteger(cost)||cost<=0||!Number.isSafeInteger(balance)||balance-cost<20000||!itemName.includes(tx.name)) {
          if(now-tx.dragAt>15000) {
            const reason=!visible(rent)?'botón de oro no visible':!goldIcon?'icono de oro no reconocido':rent.querySelector('.icon_rubies')?'precio premium':!Number.isSafeInteger(cost)||cost<=0?'coste ilegible':!Number.isSafeInteger(balance)?'saldo ilegible':balance-cost<20000?'reserva de oro insuficiente':'nombre de vista previa distinto';
            tx.retryAt=now+120000; log('Fundición aplazada: '+reason+'.','warn');
            smeltBlock('Coste, saldo o vista previa no verificables.');
          } return true;
        }
        tx.stage='rent';tx.actionAt=now;tx.cost=cost;tx.at=now;save();rent.click();return true;
      }
    }
    if (tx.stage==='packages' || tx.stage==='search' || tx.stage==='transfer') {
      if (mod!=='packages') {if(!smeltNav('#menue_packages','packages',null,'Buscando equipo para fundición.')) return true;return true;}
      const bag=document.querySelector('#inventory_nav a[data-bag-number="513"]'),inv=document.querySelector('#inv'),packages=document.querySelector('#packages');
      if (!visible(bag)||bag.getAttribute('data-available')!=='true'||!inv||!packages) {if(now-tx.at>15000) smeltBlock('Paquetes o baúl II no disponibles.');return true;}
      if (!bag.classList.contains('current')) {bag.click();return true;}
      const items=[...inv.querySelectorAll('.ui-draggable')];
      if (items.some(e=>!validItemHash(e.getAttribute('data-hash')) || (e.getAttribute('data-container-number') && e.getAttribute('data-container-number')!=='513'))) return true;
      if (tx.stage==='transfer') {
        if (items.filter(e=>e.getAttribute('data-hash')===tx.hash).length===1 && ![...packages.querySelectorAll('[data-hash]')].some(e=>e.getAttribute('data-hash')===tx.hash)) {tx.stage='place';tx.at=now;save();return true;}
        if (now-tx.actionAt>20000) {smeltBlock('Traslado a baúl II sin confirmar; no repetiré.');return false;} return true;
      }
      const priority=BUILD_CONFIG.smeltingPriority || 'crystal', names=smeltNames[priority] || [];
      // Antes de buscar paquetes, aprovechar equipo ya presente en baúl II.
      // Aplicar exactamente los mismos filtros de tipo, calidad y prioridad.
      const bagCandidates=items.map(e=>smeltItem(e,false)).filter(item=>item && (priority==='green-blue' || names.some(name=>item.name.normalize('NFKC').toLocaleLowerCase('es').split(/\s+/).includes(name.toLocaleLowerCase('es')))));
      const bagCandidate=bagCandidates.find(item=>items.filter(e=>e.getAttribute('data-hash')===item.hash).length===1);
      if (bagCandidate) {
        Object.assign(tx,{stage:'place',hash:bagCandidate.hash,name:bagCandidate.name,basis:bagCandidate.basis,quality:bagCandidate.quality,at:now});save();return true;
      }
      const greenBlueSteps=[{f:'0',fq:'0'},{f:'0',fq:'1'}];
      const stepCount=priority==='green-blue' ? greenBlueSteps.length : Math.max(names.length,1);
      const index=Number.isInteger(state.smeltPrefixIndex)?state.smeltPrefixIndex%stepCount:0;
      const query=priority==='green-blue' ? '' : (names[index] || '');
      const targetF=priority==='green-blue' ? greenBlueSteps[index].f : '0';
      const targetFq=priority==='green-blue' ? greenBlueSteps[index].fq : '-1';
      if (tx.stage==='packages') {
        const form=document.querySelector('#pf'), input=form?.querySelector('input[name="qry"]'),filter=form?.querySelector('select[name="f"]'),quality=form?.querySelector('select[name="fq"]'),submit=form?.querySelector('input[type="submit"],button[type="submit"]'); let u;
        try {u=new URL(form?.getAttribute('action'),location.href);} catch {}
        if(!u||u.origin!==location.origin||u.pathname!=='/game/index.php'||u.searchParams.get('mod')!=='packages'||u.searchParams.get('submod')!=='search'||String(form.method).toLowerCase()!=='post'||!input||!filter||!quality||!visible(submit)) {smeltBlock('Buscador de paquetes no verificable.');return false;}
        input.value=query;filter.value=targetF;quality.value=targetFq;tx.stage='search';tx.query=query;tx.typeFilter=targetF;tx.qualityFilter=targetFq;tx.at=now;save();submit.click();return true;
      }
      if (now-tx.at<1200) return true;
      const expectedF=tx.typeFilter || '0', expectedFq=tx.qualityFilter || '-1';
      if (params.get('f')!==expectedF || params.get('fq')!==expectedFq || (params.get('qry')||'')!==tx.query) {if(now-tx.at>20000) smeltBlock('Búsqueda de paquetes sin confirmar.');return true;}
      if (params.getAll('page').length>1 || (params.has('page') && !/^[1-9]\d*$/.test(params.get('page')))) {smeltBlock('Paginación de paquetes ambigua.');return false;}
      if (Number(params.get('page')||'1')!==1) {tx.stage='packages';tx.at=now;save();return true;}
      const listedPackages=[...packages.querySelectorAll('.ui-draggable[data-tooltip][data-hash]')];
      if (listedPackages.length && !listedPackages.some(e=>e.hasAttribute('data-gca-flag_double-click-event')) && now-tx.at<8000) return true;
      const candidates=listedPackages.map(e=>smeltItem(e)).filter(x=>x && (priority==='green-blue'||x.name.normalize('NFKC').toLocaleLowerCase('es').split(/\s+/).includes(tx.query.toLocaleLowerCase('es'))) && x.el.hasAttribute('data-gca-flag_double-click-event'));
      const hasSpace=goldSpace({inv,items},{width:1,height:1});
      const candidate=hasSpace ? candidates.find(x=>goldSpace({inv,items},x)) : null;
      if (!candidate) {
        state.smeltPrefixIndex=index+1;
        if (priority==='green-blue' && hasSpace && index+1<stepCount) { tx.stage='packages'; tx.at=now; save(); return true; }
        smeltDone('Sin equipo apto o sin espacio; continúo la rutina.');return true;
      }
      Object.assign(tx,{stage:'transfer',hash:candidate.hash,name:candidate.name,basis:candidate.basis,quality:candidate.quality,actionAt:now,at:now});save();candidate.el.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,view:window}));return true;
    }
    smeltBlock('Etapa desconocida.');return false;
  }
  function safeSmeltingTick() {
    try { return smeltingTick(); }
    catch (error) { smeltBlock('Error interno; revisar operación antes de continuar.'); return false; }
  }
  // Reparación del personaje: una sola pieza y un solo efecto por etapa.
  function repairItem(el) {
    if (!el || !visible(el)) return null;
    let rows; try { rows=JSON.parse(el.getAttribute('data-tooltip'))?.[0]; } catch { return null; }
    if (!Array.isArray(rows)) return null;
    const texts=rows.flat(Infinity).filter(x=>typeof x==='string');
    const name=rows[0]?.[0], refinement=texts.find(x=>/^Refinamiento\s/i.test(x))?.match(/^Refinamiento\s+([\d.]+)\s*\/\s*([\d.]+)\s*\((\d+)%\)/i);
    const owner=texts.find(x=>/^Vinculado al alma de:/i.test(x))?.replace(/^Vinculado al alma de:\s*/i,'').trim() || '';
    const hash=el.getAttribute('data-hash'), basis=el.getAttribute('data-basis'),quality=el.getAttribute('data-quality') ?? '0', level=el.getAttribute('data-level');
    const width=Number(el.getAttribute('data-measurement-x')),height=Number(el.getAttribute('data-measurement-y'));
    const refinementValue=refinement ? Number(refinement[1].replace(/\./g,'')) : NaN, refinementMax=refinement ? Number(refinement[2].replace(/\./g,'')) : NaN;
    if (typeof name!=='string'||!name.trim()||!refinement||!Number.isSafeInteger(refinementValue)||!Number.isSafeInteger(refinementMax)||refinementMax<=0||refinementValue>refinementMax||Number(refinement[3])>100||!validItemHash(hash)||!/^\d+-\d+$/.test(basis||'')||!/^\d+$/.test(level||'')||!/^\d+$/.test(quality||'')||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1) return null;
    return {el,name:name.trim(),refinement:Number(refinement[3]),refinementValue,refinementMax,hash,basis,quality,level,owner,width,height};
  }
  function repairSame(a,b) { return !!a && !!b && ['name','basis','quality','level','owner','width','height'].every(k=>a[k]===b[k]); }
  // Devuelve un rectángulo libre para arrastrar al centro del hueco, no al centro del baúl.
  function repairFreeRect(inv,item) {
    if (!inv || !Number.isInteger(item?.width) || !Number.isInteger(item?.height) || item.width<1 || item.height<1) return null;
    const box=inv.getBoundingClientRect(),cols=inv.offsetWidth/32,rows=inv.offsetHeight/32;
    if (!Number.isInteger(cols)||!Number.isInteger(rows)||cols<item.width||rows<item.height||cols>20||rows>20||!Number.isFinite(box.left)||!Number.isFinite(box.top)||!Number.isFinite(box.width)||!Number.isFinite(box.height)||box.width<=0||box.height<=0)return null;
    const cellX=box.width/cols,cellY=box.height/rows,used=[];
    for(let y=0;y<rows;y++){const row=[];for(let x=0;x<cols;x++)row.push(false);used.push(row);}
    for(const el of inv.querySelectorAll('.ui-draggable')) {
      if(!visible(el)||!validItemHash(el.getAttribute('data-hash'))||(el.getAttribute('data-container-number')&&el.getAttribute('data-container-number')!=='514'))return null;
      const w=Number(el.getAttribute('data-measurement-x')),h=Number(el.getAttribute('data-measurement-y')),rect=el.getBoundingClientRect(),dx=(rect.left-box.left)/cellX,dy=(rect.top-box.top)/cellY,x=Math.round(dx),y=Math.round(dy);
      if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||!Number.isFinite(dx)||!Number.isFinite(dy)||Math.abs(dx-x)>.1||Math.abs(dy-y)>.1||x<0||y<0||x+w>cols||y+h>rows)return null;
      for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++){if(used[j][i])return null;used[j][i]=true;}
    }
    for(let y=0;y<=rows-item.height;y++)for(let x=0;x<=cols-item.width;x++){
      let free=true;for(let j=y;j<y+item.height;j++)for(let i=x;i<x+item.width;i++)if(used[j][i])free=false;
      if(free)return {left:box.left+x*cellX,top:box.top+y*cellY,width:item.width*cellX,height:item.height*cellY};
    }
    return null;
  }
  function repairBlock(message) {
    if(state.repairTx){state.repairTx.blocked=true;state.repairTx.problem=message;}
    let acknowledged=false;
    try { acknowledged=repairAcknowledge(true); } catch { /* Mantener la pieza protegida si la lectura falla. */ }
    if (acknowledged) { state.message='Reparación aplazada: '+message+' Pieza verificada en su ranura; continúo con las demás tareas.';log(state.message,'warn');save();return; }
    state.message='Reparación sin confirmar: '+message+' Pauso las demás tareas hasta recuperar la pieza.'; log(state.message,'warn'); save();
  }
  function repairRestore(message) { state.repairTx.stage='restore';state.repairTx.reason=message;state.repairTx.at=Date.now();save();return true; }
  function repairAcknowledge(allowRunning=false) {
    const tx=state.repairTx;
    if (!tx?.blocked || (state.running && !allowRunning) || mod!=='overview' || !mainGladiatorSelected() || (params.has('doll')&&!['0','1'].includes(params.get('doll'))) || !/^(?:[2-9]|1[01])$/.test(String(tx.slot||''))) return false;
    const target=document.querySelector('#char > .ui-droppable[data-container-number="'+tx.slot+'"]');
    const item=repairItem(target?.querySelector('[data-tooltip][data-basis]'));
    if(!item || !repairSame(item,tx.item) || item.refinement!==100) return false;
    state.repairTx=null;state.repairNextAt=Date.now()+300000;state.message='Pieza comprobada en su ranura; reparación pendiente resuelta.';log(state.message,'success');save();return true;
  }
  function repairBagReady(bag,inv,expected=null) {
    const now=Date.now();
    const selected=bag.classList.contains('current');
    const loading=state.repairBagSwitchAt && now-state.repairBagSwitchAt<5000;
    const entries=inv ? [...inv.querySelectorAll('.ui-draggable')] : [];
    // Traslado/re-equipamiento: una pieza única identificada en el contenedor
    // correcto prueba su ubicación aunque otro elemento tenga datos antiguos.
    const target=expected && validItemHash(expected.hash) ? entries.filter(item=>item.getAttribute('data-hash')===expected.hash) : [];
    const container=target.length===1 ? target[0].getAttribute('data-container-number') : null;
    // Crazy Addon puede dejar el atributo ausente tras recoger un paquete.
    // Solo admitirlo para la pieza reparada identificada por el hash guardado.
    const targetVerified=selected && target.length===1 && (container==='514' || (container===null && expected.allowMissingContainer===true)) && repairSame(repairItem(target[0]),expected.item);
    const stale=!inv || (!targetVerified && entries.some(item=>item.getAttribute('data-container-number')!=='514'));
    if (!selected || loading || stale) {
      if (!state.repairBagWaitAt) {state.repairBagWaitAt=now;save();}
      if (now-state.repairBagWaitAt>=30000) {delete state.repairBagWaitAt;delete state.repairBagSwitchAt;save();return null;}
      if (!selected && (!state.repairBagSwitchAt || now-state.repairBagSwitchAt>=5000)) {state.repairBagSwitchAt=now;save();bag.click();}
      return false;
    }
    if (state.repairBagSwitchAt || state.repairBagWaitAt) {delete state.repairBagSwitchAt;delete state.repairBagWaitAt;save();}
    return true;
  }
  let repairDiagnosticPhase='inicio';
  function repairTick() {
    repairDiagnosticPhase='inicio';
    let tx=state.repairTx; const now=Date.now();
    if (!BUILD_CONFIG.modules.repair && !tx) return false;
    if (tx?.blocked) {
      if (repairAcknowledge(true)) return false;
      // Sólo reanudar etapas de lectura o previas al arrastre; nunca repetir
      // pagos, envíos o movimientos cuya confirmación esté pendiente.
      if (tx.problem==='Baúl III sin confirmar.' && ['workbench','search','find','collect','equip','restore'].includes(tx.stage) && now>=(tx.bagRecoveryAt||0)) {
        tx.blocked=false;tx.bagRecoveryAt=now+60000;tx.at=now;delete state.repairBagWaitAt;delete state.repairBagSwitchAt;
        state.message='Reintentando comprobar baúl III para completar reparación.';log(state.message,'warn');save();return true;
      }
      return false;
    }
    if (!tx) {
      if (now<(state.repairNextAt||0) || state.goldTx || state.smeltTx || state.pendingFight || state.pendingPve || state.pending) return false;
      repairDiagnosticPhase='saldo';
      if (!Number.isSafeInteger(goldBalance()) || goldBalance()<25000) {state.repairNextAt=now+300000;save();return false;}
      if (mod!=='overview' || (params.has('doll')&&!['0','1'].includes(params.get('doll')))) {
        const link=document.querySelector('#mainmenu a[href*="mod=overview"]'); let url;
        try {url=new URL(link?.getAttribute('href'),location.href);} catch {return false;}
        if (!visible(link)||url.origin!==location.origin||url.pathname!=='/game/index.php'||url.searchParams.get('mod')!=='overview'||url.searchParams.has('doll')||((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(url.searchParams).some(k=>!['mod','sh'].includes(k))) return false;
        return navigation(link,'Revisando refinamiento del personaje.');
      }
      repairDiagnosticPhase='personaje'; const selection=selectMainGladiator();
      if (selection==='unavailable') {state.repairNextAt=now+300000;state.message='No se puede verificar el gladiador; reparación aplazada.';save();return false;}
      if (selection!=='ready') return true;
      repairDiagnosticPhase='baúl'; const bag=document.querySelector('#inventory_nav a[data-bag-number="514"]'), inv=document.querySelector('#inv');
      if (!visible(bag)||bag.getAttribute('data-available')!=='true'||!inv) {state.repairNextAt=now+300000;save();return false;}
      const bagReady=repairBagReady(bag,inv);
      if (bagReady!==true) {if(bagReady===null){state.repairNextAt=now+300000;state.message='Baúl III sin confirmar; reparación aplazada.';save();return false;}return true;}
      repairDiagnosticPhase='equipo'; const equipped=[...document.querySelectorAll('#char > .ui-droppable[data-container-number] > [data-tooltip][data-basis]')].map(repairItem).filter(Boolean);
      const choice=equipped.find(x=>x.refinement<=50 && /^[2-9]$|^1[01]$/.test(x.el.parentElement?.getAttribute('data-container-number')||''));
      if (!choice) {state.repairNextAt=now+300000;save();return false;}
      repairDiagnosticPhase='espacio'; const freeRect=repairFreeRect(inv,choice);
      if(!freeRect){state.repairNextAt=now+300000;state.message='Sin espacio verificable para reparar en baúl III; lo intentaré después.';save();return false;}
      const slot=choice.el.parentElement.getAttribute('data-container-number');
      tx=state.repairTx={stage:'unequip',at:now,slot,item:{name:choice.name,hash:choice.hash,basis:choice.basis,quality:choice.quality,level:choice.level,owner:choice.owner,width:choice.width,height:choice.height,refinementValue:choice.refinementValue,refinementMax:choice.refinementMax},actionAt:now};
      state.message='Retirando equipo para reparar: '+choice.name;log(state.message,'action');save();
      if (!dragFood(choice.el,{getBoundingClientRect:()=>freeRect})) repairBlock('No se pudo iniciar el traslado al baúl III.'); return true;
    }
    const fail=(message)=>{repairBlock(message);return true;};
    if (!Number.isFinite(tx.at)||now-tx.at>180000) return fail('Tiempo agotado con pieza pendiente.');
    const bag=document.querySelector('#inventory_nav a[data-bag-number="514"]'),inv=document.querySelector('#inv');
    const bagItems=()=>inv?[...inv.querySelectorAll('[data-tooltip][data-basis]')].map(repairItem).filter(Boolean):[];
    if (mod==='overview' && ['unequip','equip','verifyEquip','restore','verifyRestore'].includes(tx.stage)) {
      const selection=selectMainGladiator();
      if (selection==='unavailable') return fail('No se puede verificar el gladiador seleccionado.');
      if (selection!=='ready') return true;
    }
    if (tx.stage==='unequip') {
      if (!visible(bag)||!bag.classList.contains('current')||!inv) return true;
      const found=bagItems().filter(x=>x.hash===tx.item.hash && repairSame(x,tx.item));
      const slot=document.querySelector('#char > .ui-droppable[data-container-number="'+tx.slot+'"]');
      if(found.length===1 && slot && !slot.querySelector('[data-basis]')) {tx.stage='workbench';tx.at=now;save();return true;}
      if(now-tx.actionAt>20000)return fail('Traslado al baúl III sin confirmar.');return true;
    }
    if (['workbench','preview','rent','resources','cancel','confirmCancel','awaitCancel','start','crafting','package','awaitPackage'].includes(tx.stage)) {
      if(mod!=='forge'||sub!=='workbench') {
        if(smeltNav('#mainmenu a[href*="submod=workbench"],#mainnav a[href*="submod=workbench"]','forge','workbench','Abriendo banco de trabajo.')) {tx.at=now;save();return true;}
        if(smeltNav('#mainmenu a.submenuswitch[href*="submod=city"]','map','city','Abriendo ciudad para el banco de trabajo.')) {tx.at=now;save();return true;}
        if(now-tx.at>25000) return tx.stage==='workbench' ? repairRestore('Banco de trabajo no disponible.') : fail('Banco de trabajo no disponible.');
        return true;
      }
      const slots=[...document.querySelectorAll('#forge_nav > div')],active=slots.findIndex(x=>x.classList.contains('tabActive'));
      if(slots.length!==6||active<0)return true;
      if(tx.stage==='workbench') {
        if(!visible(bag)||bag.getAttribute('data-available')!=='true'||!inv)return true;
        // Aún no se ha enviado pieza ni pago al banco. Intentar devolverla a
        // su ranura original, con las mismas comprobaciones de identidad.
        {const ready=repairBagReady(bag,inv,{hash:tx.item.hash,item:tx.item});if(ready===null)return repairRestore('Baúl III sin confirmar en banco de trabajo.');if(!ready)return true;}
        const item=bagItems().filter(x=>x.hash===tx.item.hash&&repairSame(x,tx.item));
        if(item.length!==1)return fail('Pieza original no identificable en baúl III.');
        const free=slots.findIndex(x=>x.classList.contains('forge_closed'));if(free<0)return repairRestore('No hay hueco libre en el banco de trabajo.');
        tx.slotIndex=free;if(active!==free){slots[free].click();return true;}
        const target=document.querySelector('#slot-closed #itembox');if(!visible(target)||target.querySelector('[data-basis]'))return repairRestore('Casilla de reparación no verificable.');
        tx.stage='preview';tx.actionAt=now;tx.at=now;save();if(!dragFood(item[0].el,target))return fail('No se pudo presentar la pieza.');return true;
      }
      if(tx.stage==='preview') {
        const preview=repairItem(document.querySelector('#slot-closed #itembox [data-basis]'));
        if(!preview||preview.hash!==tx.item.hash||!repairSame(preview,tx.item)){if(now-tx.actionAt>20000)return fail('Vista previa de pieza no confirmada.');return true;}
        const pay=document.querySelector('#slot-closed [data-rent="2"]'), cost=parseGold(pay?.textContent), balance=goldBalance();
        if(!visible(pay)||!pay.querySelector('.icon_gold')||pay.querySelector('.icon_rubies')||!Number.isSafeInteger(cost)||cost<=0||!Number.isSafeInteger(balance)||balance-cost<20000)return repairRestore('Coste en oro o reserva no verificable.');
        tx.stage='rent';tx.at=now;tx.actionAt=now;tx.cost=cost;tx.balance=balance;save();pay.click();return true;
      }
      if(tx.stage==='rent') {
        if(active===tx.slotIndex && slots[active].classList.contains('forge_opened') && goldBalance()===tx.balance-tx.cost){tx.stage='resources';tx.at=now;save();return true;}
        if(now-tx.actionAt>20000)return fail('Pago del banco sin confirmar.');return true;
      }
      if(tx.stage==='resources') {
        if(active!==tx.slotIndex||!slots[active].classList.contains('forge_opened'))return fail('Hueco de reparación inesperado.');
        const sel=document.querySelector('#resource-quality'),btn=document.querySelector('#storage-to-warehouse');
        if(!sel||!visible(btn))return fail('Crazy Addon o selector de recursos no disponible.');
        const safeOptions=[...sel.options].filter(o=>['-1','0'].includes(o.value));
        if(safeOptions.length!==2||safeOptions.some(o=>!/\(\d+\/\d+\)/.test(o.textContent))){if(now-tx.at>20000)return fail('Disponibilidad de recursos sin confirmar.');return true;}
        const option=[...sel.options].find(o=>['-1','0'].includes(o.value)&&/\((\d+)\/(\d+)\)/.test(o.textContent)&&(()=>{const m=o.textContent.match(/\((\d+)\/(\d+)\)/);return Number(m[2])>0&&Number(m[1])>=Number(m[2]);})());
        if(!option){if(!Number.isSafeInteger(tx.item.refinementValue))return fail('Refinamiento original no registrado.');tx.stage='cancel';tx.reason='Faltan recursos estándar o Ceres suficientes.';tx.at=now;save();return true;}
        sel.value=option.value;if(!['-1','0'].includes(sel.value))return fail('Calidad de recursos no verificable.');
        tx.stage='start';tx.at=now;tx.actionAt=now;tx.resourceQuality=sel.value;save();btn.click();return true;
      }
      if(tx.stage==='cancel') {
        if(active!==tx.slotIndex||!slots[active].classList.contains('forge_opened'))return fail('Ranura de cancelación no verificable.');
        const cancel=document.querySelector('#slot-opened #forge_cancel_lease');
        if(!visible(cancel)||cancel.textContent.trim()!=='Cancelar')return fail('Cancelación no disponible.');
        tx.stage='confirmCancel';tx.at=now;tx.actionAt=now;save();cancel.click();return true;
      }
      if(tx.stage==='confirmCancel') {
        const dialog=document.querySelector('#blackoutDialogForgeCancel'),confirm=document.querySelector('#linkForgeCancel');
        if(!visible(dialog)||!visible(confirm)){if(now-tx.actionAt>20000)return fail('Confirmación de cancelación no disponible.');return true;}
        const confirmLabel=(confirm.value||confirm.textContent||'').trim();
        const dialogText=String(dialog.textContent||'').normalize('NFKC');
        const safeText=/(?:recibirás de vuelta todos los objetos|¿?seguro que quieres cancelar el proceso\??)/i.test(dialogText) && !/rub[ií]|diamant|premium|reducir tiempo/i.test(dialogText);
        if(active!==tx.slotIndex||!slots[active].classList.contains('forge_opened')||!safeText||!/^s[ií]$/i.test(confirmLabel))return fail('Confirmación de cancelación ambigua.');
        tx.stage='awaitCancel';tx.at=now;tx.actionAt=now;tx.cancelled=true;save();confirm.click();return true;
      }
      if(tx.stage==='awaitCancel') {
        if(active===tx.slotIndex&&slots[active].classList.contains('forge_closed')){tx.stage='search';tx.at=now;save();return true;}
        if(now-tx.actionAt>20000)return fail('Cancelación sin confirmar.');return true;
      }
      if(tx.stage==='start') {
        const start=document.querySelector('#slot-opened #forge_start');
        if(!visible(start)||start.classList.contains('disabled')){if(now-tx.actionAt>20000)return fail('Carga de recursos sin confirmar.');return true;}
        // GCA reconstruye el selector tras cargar; la opción visible puede volver
        // a estándar aunque se hayan solicitado materiales Ceres.
        if(!['-1','0'].includes(tx.resourceQuality))return fail('Calidad de recursos solicitada no verificable.');
        const finalRefinement=parseGold(document.querySelector('#forge_refinement_base')?.textContent);
        if(!document.querySelector('#content')?.textContent.includes(tx.item.name)||!Number.isSafeInteger(tx.item.refinementMax)||tx.item.refinementMax<=0||finalRefinement!==tx.item.refinementMax)return fail('Refinamiento final o pieza no verificables.');
        tx.stage='crafting';tx.at=now;tx.actionAt=now;save();start.click();return true;
      }
      if(tx.stage==='crafting') {
        if(active!==tx.slotIndex){slots[tx.slotIndex]?.click();return true;}
        if(slots[active].classList.contains('forge_finished-succeeded')){tx.stage='package';tx.at=now;save();return true;}
        if(slots[active].classList.contains('forge_crafting')) { if(now-tx.actionAt>10000 && now-(tx.refreshedAt||0)>15000){const link=document.querySelector('#mainnav a[href*="submod=workbench"]');if(navigation(link,'Comprobando reparación.')){tx.refreshedAt=now;tx.at=now;save();}} return true; }
        if(now-tx.actionAt>20000)return fail('Inicio de reparación sin confirmar.');return true;
      }
      if(tx.stage==='package') {
        const send=document.querySelector('#slot-finished-succeeded #forge_lootbox');
        if(active!==tx.slotIndex||!slots[active].classList.contains('forge_finished-succeeded')||!visible(send)||send.textContent.trim()!=='Enviar en forma de paquete')return fail('Envío de la pieza reparada no verificable.');
        tx.stage='awaitPackage';tx.at=now;tx.actionAt=now;save();send.click();return true;
      }
      if(tx.stage==='awaitPackage') {
        if(active===tx.slotIndex && slots[active].classList.contains('forge_closed')){tx.stage='search';tx.at=now;save();return true;}
        if(now-tx.actionAt>20000)return fail('Envío al paquete sin confirmar.');return true;
      }
    }
    if(tx.stage==='search' || tx.stage==='find' || tx.stage==='collect') {
      if(mod!=='packages') {if(!smeltNav('#menue_packages','packages',null,'Buscando pieza reparada en paquetes.') && now-tx.at>25000)return fail('No se pudieron abrir los paquetes.');return true;}
      if(!visible(bag)||!inv||!document.querySelector('#packages'))return true;
      {const expected=tx.stage==='collect' && validItemHash(tx.newHash)?{hash:tx.newHash,item:tx.item,allowMissingContainer:true}:null;const ready=repairBagReady(bag,inv,expected);if(ready===null)return fail('Baúl III sin confirmar.');if(!ready)return true;}
      const packages=document.querySelector('#packages');
      if(tx.stage==='collect') {
        const found=bagItems().filter(x=>x.hash===tx.newHash&&repairSame(x,tx.item));
        if(found.length===1 && ![...packages.querySelectorAll('[data-hash]')].some(e=>e.getAttribute('data-hash')===tx.newHash)){tx.stage='equip';tx.at=now;save();return true;}
        if(now-tx.actionAt>20000)return fail('Recepción de pieza sin confirmar.');return true;
      }
      if(tx.stage==='search') {
        if(!tx.packageFilter)tx.packageFilter=packageSearchPlan(tx.item);
        const form=document.querySelector('#pf'),input=form?.querySelector('input[name="qry"]'),filter=form?.querySelector('select[name="f"]'),quality=form?.querySelector('select[name="fq"]'),submit=form?.querySelector('[type="submit"]');let u;
        try{u=new URL(form?.getAttribute('action'),location.href);}catch{}
        if(!u||u.origin!==location.origin||u.pathname!=='/game/index.php'||u.searchParams.get('mod')!=='packages'||u.searchParams.get('submod')!=='search'||String(form.method).toLowerCase()!=='post'||!input||!filter||!quality||!visible(submit))return fail('Filtro de paquetes no verificable.');
        input.value=tx.packageFilter.query;filter.value=tx.packageFilter.type;quality.value='-1';if(filter.value!==tx.packageFilter.type||quality.value!=='-1')return fail('Filtro de paquetes no disponible.');
        tx.stage='find';tx.searchRequestedAt=now;tx.at=now;tx.loadedAt=0;tx.scan={pages:[],matches:[],fingerprints:{}};save();submit.click();return true;
      }
      if(!tx.packageFilter){tx.stage='search';tx.at=now;save();return true;}
      if(params.get('f')!==tx.packageFilter.type||params.get('fq')!=='-1'||params.get('qry')!==tx.packageFilter.query||params.getAll('page').length>1){if(tx.searchRequestedAt && now-tx.searchRequestedAt<15000)return true;return fail('Filtro o página de paquetes ambiguos.');}
      if(tx.searchRequestedAt){delete tx.searchRequestedAt;save();}
      if(!tx.loadedAt){tx.loadedAt=now;save();return true;} if(now-tx.loadedAt<5000)return true;
      const page=Number(params.get('page')||'1'),scan=tx.scan,listed=[...packages.querySelectorAll('.ui-draggable[data-tooltip][data-hash]')].filter(visible);
      if(!scan||!Number.isSafeInteger(page)||page<1||page>100)return fail('Paginación de paquetes no verificable.');
      const matches=listed.map(repairItem).filter(x=>x&&(tx.cancelled?x.refinementValue===tx.item.refinementValue&&x.refinementMax===tx.item.refinementMax:x.refinement===100)&&repairSame(x,tx.item)&&/^Banco de trabajo\b/i.test((x.el.closest('.packageItem')?.textContent||'').trim()));
      const go=n=>{let u;try{u=new URL(location.href);}catch{return false;}if(u.origin!==location.origin||u.pathname!=='/game/index.php'||u.searchParams.get('mod')!=='packages'||u.searchParams.get('f')!==tx.packageFilter.type||u.searchParams.get('fq')!=='-1'||u.searchParams.get('qry')!==tx.packageFilter.query||((p)=>{const keys=[];p.forEach((_,k)=>keys.push(k));return keys;})(u.searchParams).some(k=>!['mod','f','fq','qry','sh','page'].includes(k))||n<1||n>100)return false;const key='repair:'+tx.packageFilter.type+':'+tx.packageFilter.query+':'+page+':'+n;if(tx.readNav?.key===key){if(Date.now()-tx.readNav.at<15000)return true;delete tx.readNav;save();return false;}tx.readNav={key,at:Date.now()};u.searchParams.delete('page');u.searchParams.set('page',String(n));tx.loadedAt=0;tx.at=Date.now();save();location.assign(u.href);return true;};
      if(!scan.complete){
        const expected=scan.pages.length ? scan.pages.at(-1)+1 : 1;
        if(page!==expected){if(!go(expected))return fail('No se pudo abrir la página necesaria.');return true;}
        const fp=listed.map(e=>e.getAttribute('data-hash')).filter(validItemHash).sort().join('|');
        if(fp&&Object.entries(scan.fingerprints).some(([p,v])=>Number(p)!==page&&v===fp))return fail('Página de paquetes repetida.');
        if(fp)scan.fingerprints[page]=fp;
        for(const x of matches){if(scan.matches.some(m=>m.hash===x.hash))return fail('Pieza reparada ambigua.');scan.matches.push({hash:x.hash,page});}
        scan.pages.push(page);save();
        // Priorizar la primera coincidencia bajo el orden reciente observado.
        // No se ha verificado el orden para todas las duraciones de paquete.
        if(scan.matches.length>1)return fail('Pieza reparada ambigua en la página actual.');
        if(scan.matches.length===1){scan.complete=true;save();}
        const next=document.querySelector('.paging_right_step');
        if(!scan.complete && visible(next)){if(page>=100||!go(page+1))return fail('No se pudo abrir la siguiente página de la pieza reparada.');return true;}
        if(scan.matches.length===0&&tx.packageFilter.optimized){tx.packageFilter=packageBroadPlan(tx.item);tx.stage='search';tx.at=now;save();return true;}
        if(scan.matches.length!==1)return fail('No se identificó una pieza reparada única.');scan.complete=true;save();
      }
      const found=scan.matches[0];if(page!==found.page){if(!go(found.page))return fail('No se pudo volver a la pieza reparada.');return true;}
      const item=matches.find(x=>x.hash===found.hash);if(matches.length!==1||!item||!item.el.hasAttribute('data-gca-flag_double-click-event')||!repairFreeRect(inv,tx.item)||bagItems().some(x=>x.hash===found.hash))return fail('Pieza o espacio del baúl III ambiguos antes de recoger.');
      tx.stage='collect';tx.newHash=found.hash;tx.at=now;tx.actionAt=now;save();item.el.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,view:window}));return true;
    }
    if(['equip','verifyEquip','restore','verifyRestore'].includes(tx.stage)) {
      if(mod!=='overview'||(params.has('doll')&&!['0','1'].includes(params.get('doll')))){if(!smeltNav('#mainmenu a[href*="mod=overview"]','overview',null,'Volviendo al personaje para equipar.')&&now-tx.at>25000)return fail('No se pudo abrir el personaje.');return true;}
      if(!visible(bag)||!inv)return true;
      const target=document.querySelector('#char > .ui-droppable[data-container-number="'+tx.slot+'"]');
      if(!target)return fail('Ranura original no verificable.');
      const equipped=repairItem(target.querySelector('[data-tooltip][data-basis]'));
      if(tx.stage==='verifyRestore'){
        if(equipped&&equipped.hash===tx.item.hash&&repairSame(equipped,tx.item)&&!bagItems().some(x=>x.hash===tx.item.hash)){
          if(equipped.refinement===100){state.repairTx=null;state.repairNextAt=now;state.message='Pieza reparada y equipada: '+tx.item.name;log(state.message,'success');save();return true;}
          state.repairTx=null;state.repairNextAt=now+300000;state.message='Pieza original reequipada; '+(tx.reason||'reparación aplazada.');log(state.message,'warn');save();return true;
        }
        if(now-tx.actionAt>20000)return fail('Reequipamiento original sin confirmar.');return true;
      }
      if(tx.stage==='verifyEquip'){
        if(equipped&&equipped.hash===tx.newHash&&(tx.cancelled?equipped.refinementValue===tx.item.refinementValue&&equipped.refinementMax===tx.item.refinementMax:equipped.refinement===100)&&repairSame(equipped,tx.item)&&!bagItems().some(x=>x.hash===tx.newHash)){state.repairTx=null;state.repairNextAt=tx.cancelled?now+300000:now;state.message=tx.cancelled?'Pieza recuperada y equipada; '+tx.reason:'Pieza reparada y equipada: '+tx.item.name;log(state.message,tx.cancelled?'warn':'success');save();return true;}
        if(now-tx.actionAt>20000)return fail('Reequipamiento sin confirmar.');return true;
      }
      {const hash=tx.stage==='equip'?tx.newHash:tx.stage==='restore'?tx.item?.hash:null;const ready=repairBagReady(bag,inv,hash?{hash,item:tx.item,allowMissingContainer:tx.stage==='equip'}:null);if(ready===null)return fail('Baúl III sin confirmar.');if(!ready)return true;}
      if(equipped||target.querySelector('[data-basis]'))return fail('Ranura original ocupada.');
      if(tx.stage==='restore'){
        const original=bagItems().filter(x=>x.hash===tx.item.hash&&repairSame(x,tx.item));
        if(original.length!==1)return fail('Pieza original no identificable para restaurar.');
        tx.stage='verifyRestore';tx.at=now;tx.actionAt=now;save();if(!dragFood(original[0].el,target))return fail('No se pudo restaurar la pieza original.');return true;
      }
      const candidates=bagItems().filter(x=>x.hash===tx.newHash&&(tx.cancelled?x.refinementValue===tx.item.refinementValue&&x.refinementMax===tx.item.refinementMax:x.refinement===100)&&repairSame(x,tx.item));
      if(candidates.length!==1)return fail('Pieza reparada no identificable en baúl III.');
      tx.stage='verifyEquip';tx.at=now;tx.actionAt=now;save();if(!dragFood(candidates[0].el,target))return fail('No se pudo intentar equipar la pieza.');return true;
    }
    return fail('Etapa de reparación desconocida.');
  }
  function safeRepairTick() {
    try { return repairTick(); } catch (error) {
      const kind=/^[A-Za-z]+Error$/.test(error?.name || '') ? error.name : 'Error';
      if (!state.repairTx) {
        state.repairNextAt=Date.now()+300000;
        state.message='Reparación aplazada por '+kind+' ('+repairDiagnosticPhase+') antes de mover ninguna pieza.';
        log(state.message,'warn');save();return false;
      }
      const stage=/^[A-Za-z]+$/.test(state.repairTx.stage || '') ? state.repairTx.stage : 'desconocida';
      repairBlock('Error interno ('+kind+', etapa '+stage+'); ubicación de la pieza sin confirmar.');return true;
    }
  }
  const AUCTION_TEAM_BOTS = ['cassiusferox','cassianvesper','huginnrr','prefectacilius','carrazerafan','fancarrazera','curioumbrius'];
  const AUCTION_MERC_QUERIES = ['Antonius','Lucius'];
  const AUCTION_X5_DEFAULT_CYCLE_MS = 45 * 60 * 1000;
  const AUCTION_X5_MIN_CYCLE_MS = 35 * 60 * 1000;
  const AUCTION_X5_MAX_CYCLE_MS = 70 * 60 * 1000;
  function auctionConfig() {
    const c = BUILD_CONFIG.auction || {};
    return {
      antoniusLucius: c.antoniusLucius !== false,
      usableFood: c.usableFood !== false,
      usableLimit: Number.isInteger(c.usableLimit) && c.usableLimit > 0 ? c.usableLimit : 10,
      packageFoodLimit: Number.isInteger(c.packageFoodLimit) && c.packageFoodLimit >= 0 ? c.packageFoodLimit : 20,
      goldReserve: Number.isSafeInteger(c.goldReserve) && c.goldReserve >= 0 ? c.goldReserve : 50000,
    };
  }
  function auctionClockFor(ttype) {
    state.auctionClock = state.auctionClock && typeof state.auctionClock === 'object' ? state.auctionClock : {};
    const key = ttype === '3' ? '3' : '2';
    if (!state.auctionClock[key] || typeof state.auctionClock[key] !== 'object') {
      state.auctionClock[key] = { phase: null, phaseAt: 0, lastResetAt: 0, estimatedCycleMs: AUCTION_X5_DEFAULT_CYCLE_MS, nextExpectedEndAt: 0, usableBidsThisCycle: 0, bidIds: {}, sampleIds: [] };
    }
    return state.auctionClock[key];
  }
  function parseAuctionPhaseText(raw) {
    const t = String(raw || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
    if (/muy\s+corto|very\s+short/.test(t)) return 'muy_corto';
    if (/\bcorto\b|\bshort\b/.test(t)) return 'corto';
    if (/\bmedio\b|\bmedium\b/.test(t)) return 'medio';
    if (/muy\s+largo|very\s+long/.test(t)) return 'muy_largo';
    if (/\blargo\b|\blong\b/.test(t)) return 'largo';
    return null;
  }
  function readAuctionPhase() {
    const direct = document.querySelector('.description_span_right')?.textContent;
    const parsed = parseAuctionPhaseText(direct);
    if (parsed) return parsed;
    const body = document.querySelector('#content')?.innerText || '';
    const m = body.match(/Tiempo restante de subastas:\s*([^\n]+)/i);
    return m ? parseAuctionPhaseText(m[1]) : null;
  }
  function updateAuctionClock(ttype, now = Date.now()) {
    const clock = auctionClockFor(ttype);
    const phase = readAuctionPhase();
    const ids = [...document.querySelectorAll('form[id^="auctionForm"] input[name="auctionid"]')].map(i => i.value).filter(Boolean).slice(0, 6);
    const prevPhase = clock.phase;
    const phaseReset = (prevPhase === 'muy_corto' || prevPhase === 'corto') && (phase === 'muy_largo' || phase === 'largo');
    const idReset = ids.length >= 3 && Array.isArray(clock.sampleIds) && clock.sampleIds.length >= 3 && !ids.some(id => clock.sampleIds.includes(id)) && (now - (clock.lastResetAt || 0) > 15 * 60 * 1000);
    if (phaseReset || idReset) {
      if (clock.lastResetAt > 0) {
        const observed = now - clock.lastResetAt;
        if (observed >= AUCTION_X5_MIN_CYCLE_MS && observed <= AUCTION_X5_MAX_CYCLE_MS) {
          clock.estimatedCycleMs = Math.round(((clock.estimatedCycleMs || AUCTION_X5_DEFAULT_CYCLE_MS) * 0.6) + (observed * 0.4));
        }
      }
      clock.lastResetAt = now;
      clock.nextExpectedEndAt = now + (clock.estimatedCycleMs || AUCTION_X5_DEFAULT_CYCLE_MS);
      clock.usableBidsThisCycle = 0;
      clock.bidIds = {};
      log('Nuevo ciclo de subasta x5 detectado (' + (ttype === '3' ? 'mercenarios' : 'gladiadores') + ').');
    }
    if (phase) {
      if (phase !== clock.phase) { clock.phase = phase; clock.phaseAt = now; }
      const remainingEstimate = phase === 'muy_corto' ? 4 * 60 * 1000 : phase === 'corto' ? 11 * 60 * 1000 : phase === 'medio' ? 22 * 60 * 1000 : phase === 'largo' ? 35 * 60 * 1000 : 45 * 60 * 1000;
      if (!clock.nextExpectedEndAt || clock.nextExpectedEndAt < now || phase === 'muy_corto' || phase === 'corto') {
        clock.nextExpectedEndAt = now + remainingEstimate;
      }
    }
    if (ids.length >= 3) clock.sampleIds = ids;
    return clock;
  }
  function auctionWatchUrgency(now = Date.now()) {
    if (!BUILD_CONFIG.modules.auction) return 'off';
    const clocks = ['2', '3'].map(k => state.auctionClock?.[k]).filter(Boolean);
    if (!clocks.length) return 'watch';
    for (const c of clocks) {
      if (c.phase === 'muy_corto') return 'snipe';
      if (c.nextExpectedEndAt > 0 && c.nextExpectedEndAt - now <= 5 * 60 * 1000 && c.nextExpectedEndAt - now >= -2 * 60 * 1000) return 'snipe';
    }
    for (const c of clocks) {
      if (c.phase === 'corto') return 'watch';
      if (c.nextExpectedEndAt > 0 && c.nextExpectedEndAt - now <= 12 * 60 * 1000) return 'watch';
    }
    return 'idle';
  }
  function bot24hConfig() {
    const c = BUILD_CONFIG.bot24hConfig || {};
    const valid = [8, 4, 5, 2, 3];
    const cats = Array.isArray(c.categories) ? c.categories.map(Number).filter(x => valid.includes(x)) : [];
    const minBid = Number.isSafeInteger(Number(c.minBid)) && Number(c.minBid) >= 1 ? Number(c.minBid) : 1;
    const maxBid = Number.isSafeInteger(Number(c.maxBid)) && Number(c.maxBid) >= minBid ? Number(c.maxBid) : Math.max(minBid, 5000);
    return {
      minBid,
      maxBid,
      goldReserve: Number.isSafeInteger(Number(c.goldReserve)) && Number(c.goldReserve) >= 0 ? Number(c.goldReserve) : 2000,
      sellScrolls: c.sellScrolls !== false,
      claimGold: c.claimGold !== false,
      categories: cats.length ? cats : valid,
    };
  }
  function auctionDue(now = Date.now()) {
    if (!BUILD_CONFIG.modules.auction && BUILD_CONFIG.bot24h !== true) return false;
    if (state.auctionTx) return true;
    const gold = goldBalance();
    const is24h = BUILD_CONFIG.bot24h === true;
    const reserve = is24h ? bot24hConfig().goldReserve : auctionConfig().goldReserve;
    const canScanChivato = !is24h && auctionConfig().antoniusLucius;
    if (!Number.isSafeInteger(gold) || (gold <= reserve && !canScanChivato)) return false;
    return now >= (state.auctionNextCheckAt || 0);
  }
  function auctionStatusSummary(now = Date.now()) {
    if (!BUILD_CONFIG.modules.auction) return '';
    const cfg = auctionConfig();
    const c2 = state.auctionClock?.['2'], c3 = state.auctionClock?.['3'];
    const phaseLabel = { muy_largo: 'Muy largo', largo: 'Largo', medio: 'Medio', corto: 'Corto', muy_corto: 'Muy corto' };
    const phase = phaseLabel[c3?.phase] || phaseLabel[c2?.phase] || 'Sin medir';
    const nextEnd = Math.min(...[c2?.nextExpectedEndAt, c3?.nextExpectedEndAt].filter(v => Number.isFinite(v) && v > now));
    const eta = Number.isFinite(nextEnd) ? ' · ~' + Math.max(1, Math.round((nextEnd - now) / 60000)) + ' min' : '';
    const used = c2?.usableBidsThisCycle || 0;
    return 'Subasta x5: ' + phase + eta + ' · Comida ' + used + '/' + cfg.usableLimit;
  }
  function auctionItemName(form, item) {
    try {
      const tip = JSON.parse(item?.getAttribute('data-tooltip') || 'null');
      const title = tip?.[0]?.[0]?.[0];
      if (typeof title === 'string' && title.trim()) return title.trim();
    } catch {}
    return (form?.textContent || '').trim().slice(0, 120);
  }
  function auctionPlanList(scanOnly = false) {
    if (BUILD_CONFIG.bot24h === true) {
      const cfg24 = bot24hConfig();
      const plan = [];
      for (const mode of ['2', '3']) {
        for (const category of cfg24.categories) plan.push({ mode, category, query: '', cheapest: true });
      }
      return plan;
    }
    const cfg = auctionConfig();
    const plan = [];
    if (cfg.antoniusLucius) {
      for (const mode of ['2', '3']) {
        for (const query of AUCTION_MERC_QUERIES) plan.push({ mode, category: 0, query });
      }
    }
    if (!scanOnly && cfg.usableFood) {
      const c2 = auctionClockFor('2');
      if ((c2.usableBidsThisCycle || 0) < cfg.usableLimit) plan.push({ mode: '2', category: 7, query: '' });
    }
    return plan;
  }
  function desiredAuctionLevel(levelSel, step) {
    if (!levelSel?.options?.length) return '';
    const opts = [...levelSel.options].map(o => ({ v: String(o.value), n: Number(o.value) })).filter(o => Number.isFinite(o.n));
    if (!opts.length) return String(levelSel.options[0].value);
    opts.sort((a, b) => a.n - b.n);
    const q = String(step.query || '').toLowerCase();
    const targetMin = q === 'lucius' ? 85 : q === 'antonius' ? 93 : 0;
    if (!targetMin) return opts[0].v;
    const eligible = opts.filter(o => o.n <= targetMin);
    return (eligible.length ? eligible[eligible.length - 1] : opts[0]).v;
  }
  function auctionNextInterval(urgency) {
    if (BUILD_CONFIG.bot24h === true) return 15000;
    return urgency === 'snipe' ? 25000 : urgency === 'watch' ? 150000 : 600000;
  }
  function auctionTick(confirmOnly = false) {
    const now = Date.now();
    if ((!BUILD_CONFIG.modules.auction && BUILD_CONFIG.bot24h !== true && !state.auctionTx) || !ownerActive || !state.running || captcha() || !verified()) return false;
    const cfg = auctionConfig();
    const is24h = BUILD_CONFIG.bot24h === true;
    const cfg24 = is24h ? bot24hConfig() : null;
    const effectiveReserve = is24h ? cfg24.goldReserve : cfg.goldReserve;
    const tx = state.auctionTx;
    if (tx) {
      if (mod !== 'auction') {
        if (now - tx.at > 15000) { const clock=auctionClockFor(tx.mode);clock.bidIds=clock.bidIds || {};clock.bidIds[tx.id]=true;log('Puja de subasta sin confirmar (' + tx.name + '); no se repetirá.', 'warn'); state.auctionTx = null; save(); return false; }
        return false;
      }
      const clock = updateAuctionClock(tx.mode, now);
      const gold = goldBalance();
      const accepted = [...document.querySelectorAll('.message.success,.message_box_success,.notification.success,.success,#auction_status')].some(e => visible(e) && /puja|oferta|aceptad|más alta/i.test(e.textContent || ''));
      const form = [...document.querySelectorAll('form[id^="auctionForm"]')].find(f => f.querySelector('input[name="auctionid"]')?.value === tx.id);
      const ownWin = !!(form && /ya eres el mejor postor|eres el mayor postor|oferta más alta|tu puja/i.test(form.textContent || ''));
      const goldDropped = Number.isSafeInteger(gold) && Number.isSafeInteger(tx.beforeGold) && gold === tx.beforeGold - tx.amount;
      if (goldDropped || (accepted && ownWin)) {
        clock.bidIds = clock.bidIds || {};
        clock.bidIds[tx.id] = true;
        if (tx.category === 7) clock.usableBidsThisCycle = (clock.usableBidsThisCycle || 0) + 1;
        log('Puja confirmada (' + (tx.category === 7 ? 'utilizable ' + clock.usableBidsThisCycle + '/' + cfg.usableLimit : (tx.mode === '3' ? 'mercenarios' : 'gladiadores')) + '): ' + tx.name + ' por ' + tx.amount + ' oro.', 'success');
        state.auctionTx = null; save(); return true;
      }
      if (now - tx.at > 15000) {
        log('Puja sin confirmar (' + tx.name + '); no se repetirá.', 'warn');
        clock.bidIds = clock.bidIds || {};
        clock.bidIds[tx.id] = true;
        state.auctionTx = null; save(); return false;
      }
      return true;
    }
    if (confirmOnly) return false;
    if (state.goldTx || state.repairTx || (state.smeltTx && !state.smeltTx.blocked) || state.foodBuyTx || state.npcFoodTx || state.pendingHeal) return false;
    const gold = goldBalance();
    const scanOnly = !is24h && cfg.antoniusLucius && (!Number.isSafeInteger(gold) || gold <= effectiveReserve);
    if (!scanOnly && (!Number.isSafeInteger(gold) || gold <= effectiveReserve || (is24h && gold < effectiveReserve + cfg24.minBid))) {
      if (is24h) { state.bot24hNeedGold = true; save(); return false; }
      state.auctionNextCheckAt = now + 180000; save(); return false;
    }
    if (now < (state.auctionNextCheckAt || 0)) return false;
    const plan = auctionPlanList(scanOnly);
    if (!plan.length) {
      state.auctionNextCheckAt = now + auctionNextInterval(auctionWatchUrgency(now));
      save(); return false;
    }
    if (mod !== 'auction') {
      const visibleLink = [...document.querySelectorAll('#gca_shortcuts_bar a[href*="mod=auction"], #mainmenu a[href*="mod=auction"]')].find(visible);
      if (visibleLink) { if (!navigation(visibleLink, 'Revisando subastas x5.')) return true; return true; }
      const hiddenLink = document.querySelector('#mainmenu a[href*="mod=auction"]');
      if (hiddenLink) {
        try {
          const u = new URL(hiddenLink.getAttribute('href'), location.href);
          if (u.origin === location.origin && u.pathname === '/game/index.php' && u.searchParams.get('mod') === 'auction') {
            if (now - (state.lastNavigationAt || 0) < 1500) return true;
            state.lastNavigationAt = now; state.message = 'Revisando subastas x5.'; save(); location.assign(u.href); return true;
          }
        } catch {}
      }
      state.auctionNextCheckAt = now + 120000; save(); return false;
    }
    const currentMode = params.get('ttype') === '3' ? '3' : '2';
    updateAuctionClock(currentMode, now);
    const stepIdx = Number.isInteger(state.auctionStep) && state.auctionStep >= 0 && state.auctionStep < plan.length ? state.auctionStep : 0;
    const step = plan[stepIdx];
    if (currentMode !== step.mode) {
      const tab = [...document.querySelectorAll('#mainnav a[href]')].find(a => {
        try { const u = new URL(a.href, location.href); return visible(a) && u.origin === location.origin && u.searchParams.get('mod') === 'auction' && ((u.searchParams.get('ttype') || '2') === step.mode); } catch { return false; }
      });
      if (!tab) { state.auctionNextCheckAt = now + 120000; save(); return false; }
      if (!navigation(tab, 'Abriendo subasta de ' + (step.mode === '3' ? 'mercenarios' : 'gladiadores') + '.')) return true;
      return true;
    }
    const filterForm = document.querySelector('form select[name="itemType"]')?.closest('form');
    const typeSel = filterForm?.querySelector('select[name="itemType"]');
    const levelSel = filterForm?.querySelector('select[name="itemLevel"]');
    const qualitySel = filterForm?.querySelector('select[name="itemQuality"]');
    const qryInput = filterForm?.querySelector('input[name="qry"]');
    const submitBtn = filterForm?.querySelector('input[type="submit"],button[type="submit"]');
    const currentType = Number(typeSel?.value);
    const wantedLevel = desiredAuctionLevel(levelSel, step);
    const currentLevel = levelSel ? String(levelSel.value) : '';
    const currentQuality = qualitySel ? String(qualitySel.value) : '-1';
    const currentQry = String(qryInput?.value || '').trim().toLowerCase();
    const wantedQry = String(step.query || '').trim().toLowerCase();
    if (currentType !== step.category || currentQry !== wantedQry || (qualitySel && currentQuality !== '-1') || (levelSel && wantedLevel && currentLevel !== wantedLevel)) {
      if (!filterForm || !typeSel || !submitBtn || !visible(submitBtn)) {
        state.auctionStep = (stepIdx + 1) % plan.length;
        state.auctionNextCheckAt = now + 60000; save(); return false;
      }
      if (state.auctionFilterAt && now - state.auctionFilterAt < 2500) return true;
      typeSel.value = String(step.category);
      if (levelSel && wantedLevel) levelSel.value = wantedLevel;
      if (qualitySel) qualitySel.value = '-1';
      if (qryInput) qryInput.value = step.query || '';
      state.auctionFilterAt = now; state.message = 'Filtrando subasta (' + (step.query || 'utilizables') + (wantedLevel ? ' · nv ' + wantedLevel : '') + ').'; save();
      submitBtn.click(); return true;
    }
    delete state.auctionFilterAt;
    const clock = auctionClockFor(step.mode);
    const selfLower = String(accountName || '').trim().toLowerCase();
    const forms = [...document.querySelectorAll('form[id^="auctionForm"]')];
    const spotted = [];
    const cheapCandidates = [];
    let hasUnaffordable24h = false;
    let picked = null;
    for (const form of forms) {
      const id = form.querySelector('input[name="auctionid"]')?.value || '';
      const bidBtn = form.querySelector('input[name="bid"]');
      const amount = Number(String(form.querySelector('input[name="bid_amount"]')?.value || '').replace(/\D/g, ''));
      const item = form.querySelector('[data-basis], [data-tooltip]');
      const rawName = auctionItemName(form, item);
      const text = (form.textContent || '').replace(/\s+/g, ' ');
      const lowerText = text.toLowerCase();
      const isPremium = Boolean(bidBtn && /rub[ií]|diamant|premium/i.test(bidBtn.outerHTML + ' ' + text));
      const isOwnBid = Boolean(clock.bidIds?.[id] || /ya eres el mejor postor|eres el mayor postor|oferta más alta|tu puja/i.test(text));
      const isPlayerItem = Boolean(form.querySelector('a[href*="mod=player"]'));
      const isTeamBid = AUCTION_TEAM_BOTS.some(b => b !== selfLower && lowerText.includes(b));
      const canClickBid = Boolean(id && bidBtn && visible(bidBtn) && !bidBtn.disabled && Number.isSafeInteger(amount) && amount > 0);
      if (step.category === 0 && /\b(?:antonius|lucius)\b/i.test(rawName)) {
        const hasGold = Number.isSafeInteger(gold) && Number.isSafeInteger(amount) && (gold - amount >= cfg.goldReserve);
        const bidStatus = isPremium ? 'premium' : isOwnBid ? 'own_bid' : isTeamBid ? 'team_bid' : isPlayerItem ? 'player_item' : !canClickBid ? 'unavailable' : !hasGold ? 'need_gold' : 'affordable';
        spotted.push({ id, name: rawName.slice(0, 70), kind: /\blucius\b/i.test(rawName) ? 'Lucius' : 'Antonius', amount: Number.isSafeInteger(amount) ? amount : null, mode: step.mode === '3' ? 'Mercenarios' : 'Gladiadores', bidStatus });
      }
      if (!canClickBid) continue;
      if (clock.bidIds?.[id]) continue;
      if (isPremium) continue;
      if (isOwnBid) { clock.bidIds = clock.bidIds || {}; clock.bidIds[id] = true; continue; }
      if (isPlayerItem) continue;
      if (isTeamBid) continue;
      const name = auctionItemName(form, item);
      if (step.cheapest === true && is24h) {
        const basis = item?.getAttribute('data-basis') || '';
        const bm = /^(\d+)-\d+$/.exec(basis);
        if (bm && Number(bm[1]) !== step.category) continue;
        if (amount < cfg24.minBid || amount > cfg24.maxBid) continue;
        if (gold - amount < effectiveReserve) { hasUnaffordable24h = true; continue; }
        cheapCandidates.push({ form, bidBtn, id, amount, name });
        continue;
      }
      if (gold - amount < cfg.goldReserve) continue;
      if ((step.mode === '2' || step.mode === '3') && step.category === 0) {
        if (!/\b(?:antonius|lucius)\b/i.test(name)) continue;
        if (wantedQry && !name.toLowerCase().includes(wantedQry)) continue;
      } else if (step.mode === '2' && step.category === 7) {
        const pkgFood = state.packageFoodCount;
        const pkgFoodFull = cfg.packageFoodLimit > 0 && pkgFood && (now - (pkgFood.at || 0) < 60 * 60 * 1000) && (pkgFood.page > 1 || pkgFood.count >= cfg.packageFoodLimit || (pkgFood.hasMore && pkgFood.count >= 15));
        if (pkgFoodFull) {
          if (!clock.pkgFoodLimitLogged) { clock.pkgFoodLimitLogged = true; log('Subasta: límite de comida en paquetes alcanzado (' + pkgFood.count + '/' + cfg.packageFoodLimit + '); omito pujar comida.'); save(); }
          break;
        }
        if ((clock.usableBidsThisCycle || 0) >= cfg.usableLimit) break;
        const basis = item?.getAttribute('data-basis') || '';
        if (basis && !/^7-\d+$/.test(basis)) continue;
      } else continue;
      picked = { form, bidBtn, id, amount, name };
      break;
    }
    if (!picked && cheapCandidates.length) {
      cheapCandidates.sort((a, b) => a.amount - b.amount);
      picked = cheapCandidates[0];
    }
    if (!picked && is24h && hasUnaffordable24h && now >= (state.bot24hFinanceRetryAt || 0)) {
      state.bot24hNeedGold = true;
      save();
      return false;
    }
    if (step.category === 0) {
      const stepKey = `${step.mode}:${String(step.query || 'all').toLowerCase()}`;
      const byStep = state.auctionFindsByStep && typeof state.auctionFindsByStep === 'object' ? state.auctionFindsByStep : {};
      byStep[stepKey] = { at: now, items: spotted.slice(0, 12) };
      for (const k of Object.keys(byStep)) {
        if (!byStep[k] || now - (byStep[k].at || 0) > 25 * 60 * 1000) delete byStep[k];
      }
      state.auctionFindsByStep = byStep;
      const merged = [];
      const seenFinds = new Set();
      for (const bucket of Object.values(byStep)) {
        for (const it of (bucket?.items || [])) {
          const dedupKey = it.id || `${it.mode}:${it.name}`;
          if (seenFinds.has(dedupKey)) continue;
          seenFinds.add(dedupKey);
          merged.push(it);
        }
      }
      state.auctionFinds = { at: now, items: merged.slice(0, 20) };
      save();
    }
    if (picked) {
      state.auctionTx = { id: picked.id, mode: step.mode, category: step.category, name: picked.name, amount: picked.amount, beforeGold: gold, at: now };
      state.message = 'Pujando en subasta: ' + picked.name + ' (' + picked.amount + ' oro).';
      log(state.message, 'action'); save();
      picked.bidBtn.click();
      return true;
    }
    const nextIdx = stepIdx + 1;
    if (nextIdx < plan.length) {
      state.auctionStep = nextIdx; save(); return true;
    }
    state.auctionStep = 0;
    const urgency = auctionWatchUrgency(now);
    state.auctionNextCheckAt = now + auctionNextInterval(urgency);
    save();
    return false;
  }
  function bot24hScrollDetails(el) {
    if (!el || !visible(el)) return null;
    const basis = el.getAttribute('data-basis') || '', match = /^(\d+)-\d+$/.exec(basis);
    if (!match || Number(match[1]) !== 20) return null;
    const hash = el.getAttribute('data-hash');
    const w = Number(el.getAttribute('data-measurement-x')), h = Number(el.getAttribute('data-measurement-y'));
    const val = Number(el.getAttribute('data-price-gold'));
    let name = '';
    try { name = JSON.parse(el.getAttribute('data-tooltip') || 'null')?.[0]?.[0]?.[0] || ''; } catch {}
    if (!validItemHash(hash) || w !== 1 || h !== 1 || !Number.isSafeInteger(val) || val <= 0 || !/^pergaminos?\b/i.test(String(name).trim())) return null;
    if (el.getAttribute('data-reserved') === 'true') return null;
    if (Array.isArray(state.bot24hBlockedScrolls) && state.bot24hBlockedScrolls.includes(hash)) return null;
    return { el, hash, basis, name: String(name).trim(), value: val };
  }
  function bot24hFinanceTick() {
    const now = Date.now(), cfg24 = bot24hConfig(), gold = goldBalance();
    if (state.bot24hGoldClaim) {
      const c = state.bot24hGoldClaim;
      if (mod !== 'packages') { smeltNav('#menue_packages', 'packages', null, 'Comprobando cobro de oro 24h.'); return true; }
      const box = document.querySelector('#packages');
      const still = box && [...box.querySelectorAll('.packageItem .ui-draggable[data-hash]')].some(e => e.getAttribute('data-hash') === c.hash);
      if (box && !still && Number.isSafeInteger(gold) && gold === c.balanceBefore + c.amount) {
        state.bot24hGoldClaim = null;
        state.bot24hNeedGold = gold < cfg24.goldReserve + cfg24.minBid;
        log('Oro 24h cobrado: +' + c.amount.toLocaleString('es-ES') + '.', 'success');
        save();
        return true;
      }
      if (now - c.at > 25000) {
        state.bot24hGoldClaim = null;
        state.bot24hFinanceRetryAt = now + 120000;
        state.bot24hNeedGold = false;
        log('Cobro de oro 24h sin confirmar; aplazado.', 'warn');
        save();
        return false;
      }
      return true;
    }
    if (state.bot24hScrollTx) {
      const tx = state.bot24hScrollTx;
      if (tx.stage === 'transfer') {
        if (mod !== 'packages') { smeltNav('#menue_packages', 'packages', null, 'Comprobando traslado de pergamino.'); return true; }
        const bag = document.querySelector('#inventory_nav a[data-bag-number="512"]');
        const inv = document.querySelector('#inv'), box = document.querySelector('#packages');
        if (!visible(bag) || !inv || !box) return true;
        if (!bag.classList.contains('current')) { bag.click(); return true; }
        const inInv = inventoryItemByHash(tx.hash);
        const inPkg = [...box.querySelectorAll('[data-hash]')].some(e => e.getAttribute('data-hash') === tx.hash);
        if (inInv && !inPkg) { tx.stage = 'npc'; tx.at = now; save(); return true; }
        if (now - tx.at > 25000) {
          state.bot24hBlockedScrolls = [...(state.bot24hBlockedScrolls || []).slice(-30), tx.hash];
          state.bot24hScrollTx = null; state.bot24hScrollRetryAt = now + 120000; state.bot24hNeedGold = false; save(); return false;
        }
        return true;
      }
      const vendors = [...document.querySelectorAll('#mainmenu a[href]')].map(e => {
        try {
          const u = new URL(e.href, location.href);
          if (!visible(e) || u.origin !== location.origin || u.pathname !== '/game/index.php' || u.searchParams.get('mod') !== 'inventory' || !/^\d+$/.test(u.searchParams.get('sub') || '')) return null;
          return { el: e, sub: u.searchParams.get('sub'), name: (e.textContent || '').trim().toLowerCase() };
        } catch { return null; }
      }).filter(Boolean);
      const vendor = vendors.find(v => v.name === 'alquimista') || vendors[0];
      if (!vendor) { if (smeltNav('#mainmenu a.submenuswitch[href*="submod=city"]', 'map', 'city', 'Abriendo ciudad para vender pergamino.')) return true; return true; }
      if (mod !== 'inventory' || params.get('sub') !== vendor.sub) { navigation(vendor.el, 'Abriendo alquimista para vender pergamino.'); return true; }
      if (params.get('subsub') !== '2') {
        const tab = [...document.querySelectorAll('#shop_nav a[href]')].find(e => {
          try { const u = new URL(e.href, location.href); return visible(e) && u.searchParams.get('sub') === vendor.sub && u.searchParams.get('subsub') === '2'; } catch { return false; }
        });
        if (tab) { navigation(tab, 'Abriendo pestaña de venta del alquimista.'); return true; }
        state.bot24hScrollTx = null; state.bot24hScrollRetryAt = now + 120000; save(); return false;
      }
      const bag = document.querySelector('#inventory_nav a[data-bag-number="512"]'), shop = document.querySelector('#shop');
      if (!visible(bag) || !visible(shop)) return true;
      if (!bag.classList.contains('current')) { bag.click(); return true; }
      if (tx.stage === 'npcSold') {
        const sold = [...shop.querySelectorAll('[data-hash]')].some(e => e.getAttribute('data-hash') === tx.hash);
        if (!inventoryItemByHash(tx.hash) && sold && Number.isSafeInteger(gold) && gold === tx.balanceBefore + tx.value) {
          state.bot24hScrollTx = null;
          state.bot24hNeedGold = gold < cfg24.goldReserve + cfg24.minBid;
          log('Pergamino vendido para 24h: ' + tx.name + ' (+' + tx.value.toLocaleString('es-ES') + ' oro).', 'success');
          save();
          return true;
        }
        if (now - tx.at > 25000) {
          state.bot24hBlockedScrolls = [...(state.bot24hBlockedScrolls || []).slice(-30), tx.hash];
          state.bot24hScrollTx = null; state.bot24hScrollRetryAt = now + 120000; state.bot24hNeedGold = false; save(); return false;
        }
        return true;
      }
      const el = inventoryItemByHash(tx.hash), item = bot24hScrollDetails(el);
      if (!item) { state.bot24hScrollTx = null; state.bot24hScrollRetryAt = now + 120000; save(); return false; }
      const sr = shop.getBoundingClientRect(), cols = shop.offsetWidth / 32, rows = shop.offsetHeight / 32;
      let cell = null;
      if (sr && Number.isInteger(cols) && Number.isInteger(rows) && cols >= 1 && rows >= 1) {
        const w = sr.width / cols, h = sr.height / rows, occ = [...shop.querySelectorAll('.ui-draggable')].filter(visible).map(e => e.getBoundingClientRect());
        outer: for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
          const c = { left: sr.left + x * w, top: sr.top + y * h, width: w, height: h, right: sr.left + (x + 1) * w, bottom: sr.top + (y + 1) * h };
          if (!occ.some(o => c.left < o.right && c.right > o.left && c.top < o.bottom && c.bottom > o.top)) { cell = { getBoundingClientRect: () => c }; break outer; }
        }
      }
      if (!cell || !Number.isSafeInteger(gold)) { state.bot24hScrollTx = null; state.bot24hScrollRetryAt = now + 120000; save(); return false; }
      tx.stage = 'npcSold'; tx.at = now; tx.balanceBefore = gold; save();
      dragFood(el, cell);
      return true;
    }
    const needGold = state.bot24hNeedGold || (Number.isSafeInteger(gold) && gold < cfg24.goldReserve + cfg24.minBid);
    if (!needGold || now < (state.bot24hFinanceRetryAt || 0)) return false;
    if (cfg24.claimGold && now >= (state.bot24hGoldRetryAt || 0)) {
      if (mod !== 'packages') { smeltNav('#menue_packages', 'packages', null, 'Buscando oro en paquetes (24h).'); return true; }
      if (params.get('f') !== '14') {
        const link = [...document.querySelectorAll('#mainnav a[href]')].find(a => {
          try { const u = new URL(a.href, location.href); return visible(a) && u.searchParams.get('mod') === 'packages' && u.searchParams.get('f') === '14' && !u.searchParams.has('fq'); } catch { return false; }
        });
        if (link) { navigation(link, 'Abriendo paquetes de oro (24h).'); return true; }
      } else {
        const box = document.querySelector('#packages');
        const cand = box && [...box.querySelectorAll('.packageItem .ui-draggable[data-hash]')].map(el => {
          const hash = el.getAttribute('data-hash'), p = Number(el.getAttribute('data-price-gold')), a = Number(el.getAttribute('data-amount'));
          const amt = p * a;
          return visible(el) && el.hasAttribute('data-gca-flag_double-click-event') && validItemHash(hash) && Number.isSafeInteger(amt) && amt > 0 ? { el, hash, amount: amt } : null;
        }).find(Boolean);
        if (cand && Number.isSafeInteger(gold)) {
          state.bot24hGoldClaim = { hash: cand.hash, amount: cand.amount, balanceBefore: gold, at: now };
          save();
          cand.el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window }));
          return true;
        }
        state.bot24hGoldRetryAt = now + 120000;
      }
    }
    if (cfg24.sellScrolls && now >= (state.bot24hScrollRetryAt || 0)) {
      if (mod !== 'packages') { smeltNav('#menue_packages', 'packages', null, 'Buscando pergaminos para financiar 24h.'); return true; }
      const bag = document.querySelector('#inventory_nav a[data-bag-number="512"]'), inv = document.querySelector('#inv'), box = document.querySelector('#packages');
      if (visible(bag) && inv) {
        if (!bag.classList.contains('current')) { bag.click(); return true; }
        const bagScroll = [...inv.querySelectorAll('.ui-draggable[data-basis]')].map(bot24hScrollDetails).find(Boolean);
        if (bagScroll) { state.bot24hScrollTx = { ...bagScroll, stage: 'npc', at: now }; save(); return true; }
        if (params.get('f') !== '20') {
          const form = document.querySelector('#pf'), qry = form?.querySelector('input[name="qry"]'), sel = form?.querySelector('select[name="f"]'), fq = form?.querySelector('select[name="fq"]'), sub = form?.querySelector('[type="submit"]');
          if (form && qry && sel && fq && visible(sub) && [...sel.options].some(o => o.value === '20')) {
            qry.value = ''; sel.value = '20'; fq.value = '-1'; sub.click(); return true;
          }
        } else if (box) {
          const pkgScroll = [...box.querySelectorAll('.packageItem .ui-draggable[data-hash]')].filter(e => e.hasAttribute('data-gca-flag_double-click-event')).map(bot24hScrollDetails).find(s => s && goldSpace({ inv, items: [...inv.querySelectorAll('.ui-draggable')] }, { width: 1, height: 1 }));
          if (pkgScroll) {
            state.bot24hScrollTx = { ...pkgScroll, stage: 'transfer', at: now };
            save();
            pkgScroll.el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window }));
            return true;
          }
        }
      }
      state.bot24hScrollRetryAt = now + 120000;
    }
    state.bot24hNeedGold = false;
    state.bot24hFinanceRetryAt = now + 120000;
    save();
    return false;
  }
  function bot24hTick() {
    if (BUILD_CONFIG.bot24h !== true || !ownerActive || !state.running || captcha() || !verified()) return false;
    if ((state.bot24hGoldClaim || state.bot24hScrollTx) && bot24hFinanceTick()) return true;
    if (state.auctionTx && auctionTick(true)) return true;
    if (state.smeltTx && safeSmeltingTick()) return true;
    if (bot24hFinanceTick()) return true;
    if (Date.now() >= (state.smeltNextAt || 0) && safeSmeltingTick()) return true;
    if (auctionTick(false)) return true;
    return false;
  }


