function createXPanel() {
  const xsite = raw => /^https:\/\/(?:www\.)?(?:x|twitter)\.com\//i.test(raw || '');
  const labels = {video:'Vidéo',photo:'Photo',gif:'GIF animé',live:'EN DIRECT'};
  let enabled=false, selection=null, page=null, snapshot=null, thread=null, waiting=false, scanBusy=false;
  const retryDelays=[300,700,1400,2400];
  let detectionTimer, detecting=false, closed=false, saved={};
  window.addEventListener('pagehide',()=>{closed=true;clearTimeout(detectionTimer);},{once:true});
  const choices=new Map();
  const limit=()=>VBProfiles.fileLimit(el('x-limit'),el('x-unlimited'));
  const picked=()=>filtered().filter(i=>choices.get(i.key)?.checked);
  let limitLoaded=false;
  const storageKey=()=> 'x-navigation-'+tabId;
  async function memory() {return (await chrome.storage.session.get(storageKey()))[storageKey()] || {};}
  async function remember(values) {await chrome.storage.session.set({[storageKey()]:values});}
  async function inPage(command,arg) {
    await chrome.scripting.executeScript({target:{tabId},files:['x-page.js']});
    const [frame]=await chrome.scripting.executeScript({target:{tabId},func:(op,value)=>globalThis.videoBraveX[op](value),args:[command,arg ?? null]});
    if (frame?.result == null) throw Error('X.com charge son lecteur. Rouvre le panneau dans un instant.');
    return frame.result;
  }
  function report(error) {feedback=error.message || String(error);el('notice').textContent=feedback;previousView='';}
  function caller(fn) {return () => fn().catch(report);}
  function applySelection(item,keepName=false) {
    selection=item;
    url=item?.post || '';title=item?.name || '';
    if (title) el('page').textContent=title;
    if (!keepName || !el('filename').value) el('filename').value=title;
    el('x-card').hidden=!item;
    el('x-author').textContent=item?.author ? '@'+item.author : '';
    el('x-kind').classList.toggle('on-air',item?.kind==='live');
    el('x-kind').textContent=item ? labels[item.kind]+(item.audio==='no' ? ' · Sans piste audio' : '') : '';
    const img=el('x-thumb');img.hidden=!item?.thumb;
    if (item?.thumb) img.src=item.thumb; else img.removeAttribute('src');
    el('x-as-live').checked=item?.kind==='live';
    el('x-schedule').hidden=item?.kind!=='live';
    el('x-reader').hidden=!item || item.kind==='photo' || item.kind==='live';
  }
  function showSession() {
    const resume=saved.returnUrl;
    el('x-login').hidden=!page?.loggedOut;
    el('x-return').hidden=!page?.signedIn || !xsite(resume) || !/\/(?:status\/\d+|i\/broadcasts\/[a-z\d]+)\/?$/i.test(resume) || resume===page.here;
    el('x-session').hidden=el('x-login').hidden && el('x-return').hidden;
  }
  async function detect(step=0) {
    if (closed || detecting || selection || scanBusy || thread) return;
    detecting=true;
    el('x-detect').disabled=true;
    let failed=false;
    try {
      page=await inPage('inspect');
      if (closed || thread || scanBusy) return;
      applySelection(page.focus,true);
      showSession();
      if (saved.thread && page.contentReady && page.here?.split('/').pop()===saved.thread.split('/').pop()) {
        saved={...saved,thread:null}; await remember(saved);
        try {await scan(-6);} catch (error) {report(error);}
      }
    } catch (error) {
      failed=true;
      if (step===retryDelays.length) report(error);
    } finally {
      detecting=false;
      if (!closed) {
        const search=!selection && !thread && !scanBusy && !page?.loggedOut;
        const again=search && step<retryDelays.length;
        el('x-detect').hidden=!search || again;
        el('x-detect').disabled=again;
        if (!selection) {
          if (page?.loggedOut) el('page').textContent='Connecte-toi sur X.com pour afficher cette publication.';
          else if (again) el('page').textContent='Recherche du premier lecteur visible…';
          else if (failed) el('page').textContent='La page X.com n’a pas répondu. Recharge cet onglet, puis rouvre le panneau.';
          else if (page?.unlinked) el('page').textContent='La vidéo est visible. X.com n’a pas encore indiqué sa publication. Actualise la détection ou ouvre le post.';
          else el('page').textContent=page?.anchor ? 'Aucune vidéo à l’écran. Tu peux voir les médias de la publication visible.' :
            'Fais apparaître une vidéo dans le fil, puis actualise la détection.';
        }
        if (again) detectionTimer=setTimeout(()=>detect(step+1).catch(report),retryDelays[step]);
        previousView='';
        if (snapshot) await refresh();
      }
    }
  }
  async function identify(tab) {
    enabled=xsite(tab.url);
    if (!enabled) return false;
    for (const id of ['paste','tracks-panel','live','yt-playback','capturehint']) el(id).hidden=true;
    el('x-actions').hidden=false;
    el('source-heading').textContent='Média X.com';
    el('start').textContent='Télécharger';
    saved=await memory();
    await detect();
    return true;
  }
  function update(state) {
    snapshot=state;
    if (!enabled) return;
    el('start').disabled=waiting || !selection || !state.folder || selection.protected ||
      state.jobs.some(j=>j.xMedia?.key===selection.key && ['active','queued','capturing','finalizing'].includes(j.state));
    el('x-play').disabled=waiting || !state.folder || !selection || selection.protected || state.jobs.some(j=>j.state==='capturing');
    el('x-thread').disabled=scanBusy || !page?.anchor || state.jobs.some(j=>j.state==='capturing');
    const total=picked().length, max=limit();
    el('x-save').disabled=waiting || scanBusy || !state.folder || !total || max===null || (max>0 && total>max);
    el('x-more').disabled=scanBusy || Boolean(thread?.boundary);
    el('x-login').disabled=state.jobs.some(j=>j.state==='capturing');
  }
  function filtered() {
    return (thread?.items || []).filter(i=>el('x-replies').checked ||
      i.author.toLowerCase()===thread.author.toLowerCase());
  }
  function draw() {
    if (!thread) return;
    const items=filtered(), rows=[];
    for (const item of items) {
      const choice=choices.get(item.key);
      const box=node('div','','x-entry'), label=node('label','','x-entry-top'), check=document.createElement('input');
      check.type='checkbox';check.checked=choice.checked;check.disabled=Boolean(item.protected);
      check.onchange=()=>{
        const max=limit();
        if (check.checked && (max===null || max>0 && picked().length>=max)) check.checked=false;
        choice.checked=check.checked;count();
      };
      label.append(check);
      if (item.thumb) {
        const image=document.createElement('img');image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';image.src=item.thumb;label.append(image);
      }
      label.append(document.createTextNode([labels[item.kind],item.author ? '@'+item.author : '',
        item.protected ? 'Protégé' : item.audio==='no' ? 'Sans piste audio' : ''].filter(Boolean).join(' · ')));
      const field=document.createElement('input');field.value=choice.name;field.maxLength=80;
      field.setAttribute('aria-label','Nom du fichier de '+item.name);
      field.oninput=()=>{choice.name=field.value;};
      box.append(label,field);rows.push(box);
    }
    el('x-items').replaceChildren(...rows);count();
  }
  function count() {
    const items=filtered(), total=picked().length, max=limit();
    el('x-limit').disabled=el('x-unlimited').checked;
    el('x-select-all').disabled=max===null || waiting || scanBusy;
    el('x-count').textContent=total+' sur '+items.length+' sélectionnés dans la partie parcourue.'+
      (max===null?' Saisis un entier à partir de 1.':max>0 && total>max?' Le lot dépasse le maximum. Ajuste ta sélection ou clique sur « Tout sélectionner ».':
        max>0 && total===max?' Maximum du lot atteint.':'')+
      (thread?.boundary ? ' Fin des réponses affichées.' : ' Cherche la suite pour inclure d’autres réponses.');
    if (snapshot) update(snapshot);
  }
  async function scan(rounds) {
    if (scanBusy) return;
    scanBusy=true;el('x-list').hidden=false;el('x-count').textContent='Lecture de la discussion…';
    if (snapshot) update(snapshot);
    try {
      if (!limitLoaded) {
        const value=await VBProfiles.savedLimit();el('x-limit').value=value.files;el('x-unlimited').checked=value.unlimited;limitLoaded=true;
      }
      const found=await inPage('collect',rounds);
      thread=found;
      let total=picked().length;
      const visible=new Set(filtered().map(i=>i.key)), max=limit();
      for (const i of found.items) {
        if (choices.has(i.key)) continue;
        const checked=!i.protected && visible.has(i.key) && max!==null && (!max || total<max);
        choices.set(i.key,{name:i.name,checked});if (checked) total++;
      }
      draw();
    } finally {scanBusy=false;if(thread)count();else if(snapshot)update(snapshot);}
  }
  async function navigate(to, extra={}) {
    if (snapshot?.jobs.some(j=>j.state==='capturing')) throw Error('Termine d’abord la capture dans cet onglet.');
    if (!xsite(to)) throw Error('Cette publication X.com est introuvable.');
    await remember(extra);
    await chrome.tabs.update(tabId,{url:to});
    window.close();
  }
  async function openThread() {
    const anchor=page?.root || page?.here || page?.anchor;
    if (!anchor || anchor.includes('/i/broadcasts/')) throw Error('Ouvre la publication associée au direct pour examiner ses réponses.');
    if (page.detail || !page.here || page.here.split('/').pop()!==anchor.split('/').pop()) return navigate(anchor,{thread:anchor});
    await scan(-6);
  }
  function ask(message) {
    const dialog=el('x-confirm');
    el('x-confirm-text').textContent=message;
    dialog.returnValue='cancel';
    return new Promise(resolve=>{
      dialog.addEventListener('close',()=>resolve(dialog.returnValue==='save'),{once:true});
      dialog.showModal();
    });
  }
  function stopTime(live) {
    if (!live) return null;
    const v=el('x-stop').value;
    if (!v) return null;
    if (v==='clock') {
      const time=el('x-clock').value;
      if (!/^\d\d:\d\d$/.test(time)) throw Error('Choisis l’heure locale du prochain arrêt.');
      const [h,m]=time.split(':').map(Number), date=new Date();
      date.setHours(h,m,0,0);
      if (date.getTime()<=Date.now()) date.setDate(date.getDate()+1);
      return date.getTime()/1000;
    }
    const minutes=Number(v==='custom' ? el('x-mins').value : v);
    if (!Number.isInteger(minutes) || minutes<1 || minutes>10080) throw Error('Choisis entre 1 et 10 080 minutes.');
    return Date.now()/1000+minutes*60;
  }
  async function submit(items,{capture=false,resumeId=null,subfolder='',batchLimit=1}={}) {
    if (waiting || !items.length) return;
    if (batchLimit===null || batchLimit>0 && items.length>batchLimit) throw Error('Ajuste le maximum de fichiers ou ta sélection.');
    waiting=true; if(snapshot)update(snapshot);
    try {
      const batch=crypto.randomUUID();
      const request={items:items.map(i=>({post:i.post,slot:i.slot,kind:i.kind,name:i.name,asset:i.asset || '',audio:i.audio})),subfolder,batch,resumeId,limit:batchLimit};
      const {names:outputs}=await api({type:'x-plan',...request});
      const warnings=[];
      for (const [index,out] of outputs.entries()) {
        const item=items[index], dot=out.name.lastIndexOf('.');
        if (out.previouslySaved) warnings.push(item.name+' · Déjà présent dans l’historique');
        if (item.audio==='no' && item.kind!=='photo') warnings.push(item.name+' · Sans piste audio');
        if (out.name.slice(0,dot)!==item.name.trim()) warnings.push('Nom proposé · '+out.name);
      }
      if (warnings.length && !await ask(warnings.join('\n')+'\n\nEnregistrer cette sélection ?')) return;
      for (const item of request.items) item.allowSilent=item.audio==='no';
      if (capture) {
        const original=items[0], media={...request.items[0],key:original.key};
        const r=await chrome.runtime.sendMessage({type:'start',target:'capture-worker',kind:original.kind==='live'?'x-live':'x-playback',
          tabId,url:original.post,media,resumeId,stopAt:stopTime(original.kind==='live')});
        if (!r?.ok) throw Error(r?.error || 'Brave a refusé la capture.');
        feedback='Enregistrement démarré dans cet onglet.';
      } else {
        const r=await api({type:'x-add',...request});
        feedback=r.added+' média'+(r.added>1?'s':'')+' dans la file.';
      }
    } finally {waiting=false;previousView='';await refresh();}
  }
  async function one(forceReader=false) {
    if (!selection) return;
    if (selection.protected) throw Error('Ce lecteur utilise un contenu protégé.');
    const item={...selection,name:el('filename').value.trim()};
    if (el('x-as-live').checked) item.kind='live';
    if (item.post.includes('/i/broadcasts/') && !page.here?.includes('/i/broadcasts/') && item.kind==='live' && !item.inPlayer)
      return navigate(item.post,{});
    const queued=snapshot?.jobs.find(j=>j.xMedia?.key===item.key && j.state==='reader');
    await submit([item],{capture:forceReader || item.kind==='live',resumeId:queued?.id});
  }
  async function readerJob(j) {
    const key=j.xMedia.key;
    if (!enabled || !page || (page.here!==j.url && selection?.key!==key)) {
      return navigate(j.url+(j.url.includes('/status/') && j.xMedia.kind!=='live' ? '/video/'+j.xMedia.slot : ''),{});
    }
    const now=await inPage('lookup',key);
    if (!now.item) throw Error('Fais apparaître ce média dans la publication, lance sa lecture, puis réessaie.');
    applySelection({...now.item,kind:j.xMedia.kind==='live'?'live':now.item.kind,name:j.xMedia.name});
    await submit([{...selection,audio:now.item.audio==='unknown'?j.xMedia.audio:now.item.audio}],{capture:true,resumeId:j.id});
  }
  el('x-thread').onclick=caller(openThread);
  el('x-detect').onclick=caller(()=>detect());
  el('x-more').onclick=caller(()=>scan(12));
  el('x-replies').onchange=draw;
  el('x-limit').oninput=el('x-limit').onchange=el('x-unlimited').onchange=caller(async()=>{
    count();await VBProfiles.storeLimit(el('x-limit'),el('x-unlimited'));count();
  });
  el('x-select-all').onclick=()=>{
    const max=limit();if (max===null) return;
    const items=filtered();
    let total=0;
    for (const item of items) {
      const row=choices.get(item.key);
      if (row.checked && (!max || total<max)) total++;
      else row.checked=false;
    }
    for (const item of items) {
      const row=choices.get(item.key);
      if (!item.protected && !row.checked && (!max || total<max)) {row.checked=true;total++;}
    }
    draw();
  };
  el('x-save').onclick=caller(()=>submit(filtered().filter(i=>choices.get(i.key)?.checked).map(i=>({...i,name:choices.get(i.key).name})),
    {subfolder:el('x-sub').value.trim(),batchLimit:limit()}));
  el('x-play').onclick=caller(()=>one(true));
  el('x-as-live').onchange=()=>{el('x-schedule').hidden=!el('x-as-live').checked;};
  el('x-stop').onchange=()=>{el('x-clock-wrap').hidden=el('x-stop').value!=='clock';el('x-mins-wrap').hidden=el('x-stop').value!=='custom';};
  el('x-login').onclick=caller(async()=>{
    const old=await memory();const url=page?.here || page?.anchor || old.returnUrl || null;
    await navigate('https://x.com/i/flow/login',{...old,returnUrl:url});
  });
  el('x-return').onclick=caller(async()=>{const old=await memory();if(old.returnUrl) await navigate(old.returnUrl,{});});
  return {identify,update,one:caller(one),readerJob:j=>readerJob(j).catch(report),get enabled(){return enabled;}};
}

