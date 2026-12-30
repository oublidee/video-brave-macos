const el = id => document.getElementById(id);
let url = '', title = '', manual = false, tabId, tiktokTab=false;
let offeredFor = '';
function playbackAvailable() {
  return !manual && /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(url);
}
function showPlayback(source) {
  if (source !== url || !playbackAvailable()) return;
  el('yt-playback').hidden = false;
  el('yt-playback').open = true;
  offeredFor = source;
}
function node(tag, text, cls) {
  const n = document.createElement(tag);
  n.textContent = text || '';
  if (cls) n.className = cls;
  return n;
}
const names = {finalizing:'Finalisation',reader:'À démarrer dans le lecteur',confirm_audio:'À confirmer',capturing:'Enregistrement',active:'En cours',queued:'En attente',skipped:'À reprendre',done:'Terminé',error:'Échec',cancelled:'Stoppé'};
let visibleJobs=60, onlySkipped=false, openedProfile=null;
function row(j,paused) {
  const card = node('article'), controls = node('div','','controls');
  card.append(node('strong',j.title || j.url));
  if (j.tracks) {
    const audio = j.tracks.audio.map(code => code.replace(/-desc$/, ' (audiodescription)')).join(', ') || 'automatique';
    const subs = j.tracks.subs.map(key => key.replace('source:', '').replace('auto:', '') +
      (key.startsWith('auto:') ? ' (auto)' : '')).join(', ') || 'aucun';
    card.append(node('p', 'Audio · '+audio+'  /  Sous-titres · '+subs, 'track-summary'));
  }
  const percent = j.percent == null ? '' : ' · '+Math.round(j.percent)+' %';
  const label=paused && ['active','capturing'].includes(j.state) && !j.live && !j.finalizeFirst ? 'En pause' : names[j.state];
  controls.append(node('span',(j.partial && j.state==='done' ? 'Partie conservée' : label)+(j.state === 'active' ? percent : ''),'state'));
  const cmd = {reader:['Retirer','cancel'],capturing:['Abandonner la capture','cancel'],active:['Stopper','cancel'],queued:['Retirer','cancel'],skipped:['Reprendre','resume-item'],done:['Afficher dans le Finder','reveal'],error:['Réessayer','retry'],cancelled:['Relancer','retry']}[j.state];
  if ((['queued','reader'].includes(j.state) || (!j.live && ['active','capturing'].includes(j.state))) && !j.finalizeFirst) {
    const skip=node('button','Passer');skip.disabled=Boolean(j.controlTarget);
    skip.onclick=()=>action('skip',j.id);controls.append(skip);
  }
  if ((j.state==='active' || j.state==='capturing') && (j.browserCapture || j.live) && j.recording) {
    const stop=node('button','Terminer et garder');
    stop.onclick=()=>action('finish',j.id);
    controls.append(stop);
  }
  if (j.state==='confirm_audio') {
    for (const [label,type] of [['Annuler','cancel'],['Télécharger','keep-silent']]) {
      const button=node('button',label);button.onclick=()=>action(type,j.id);controls.append(button);
    }
  } else if (j.state==='reader' || (j.errorCode==='x_reader' && j.state==='error')) {
    const button=node('button',j.state==='reader' ? 'Enregistrer ce direct' : 'Reprendre dans le lecteur X.com');
    button.onclick=()=>{
      if (j.xMedia) return xPanel.readerJob(j);
      if (tiktokTab && url===j.url) return recordTab('tiktok-live',j.id);
      return chrome.tabs.create({url:j.url});
    };
    controls.append(button);
  }
  if (j.errorCode === 'youtube_age_required' && j.state === 'error' && j.url === url && playbackAvailable()) {
    const option = node('button','Voir l’option de lecture');
    option.onclick = () => {showPlayback(j.url); el('save-playback').focus();};
    controls.append(option);
  } else if (cmd && !(j.browserCapture && j.state==='cancelled')) {
    const button = node('button',cmd[0]);
    button.onclick = () => {
      if (j.restartFromTab && j.state==='skipped') {
        if (j.xMedia) return xPanel.readerJob(j);
        if (url!==j.url || !playbackAvailable()) return chrome.tabs.create({url:j.url});
        return recordTab('youtube-playback',j.id);
      }
      if(cmd[1]==='retry' && j.live && !j.browserCapture && /tiktok\.com\//.test(j.url)) {
        if(tiktokTab) return enqueue(true);
        feedback='Ouvre le LIVE dans TikTok puis clique sur Enregistrer l’onglet LIVE TikTok.';
        previousView='';return refresh();
      }
      return action(cmd[1],j.id);
    };
    controls.append(button);
  }
  if (j.state==='capturing') {
    const seconds=j.startedAt ? Math.max(0,Math.floor(Date.now()/1000-j.startedAt)) : null;
    const duration=seconds===null?'':Math.floor(seconds/60)+' min '+seconds%60+' s · ';
    controls.append(node('span',duration+((j.bytes || 0)/1048576).toFixed(1)+' Mo'));
    if (j.stopAt) card.append(node('p','Arrêt prévu à '+new Date(j.stopAt*1000).toLocaleTimeString('fr-FR'),'track-summary'));
  }
  if (j.duration>0 && j.state!=='capturing') card.append(node('p','Durée conservée · '+Math.floor(j.duration/60)+' min '+Math.round(j.duration%60)+' s','track-summary'));
  card.append(controls);
  if (j.state === 'active') {
    const bar = node('progress');
    bar.max=100;
    if (j.percent != null) bar.value=j.percent;
    bar.setAttribute('aria-label','Progression du flux en cours');
    card.append(bar);
  }
  card.append(node('div',j.state === 'done' ? [j.message,j.path].filter(Boolean).join('\n') : j.message || j.folder,'detail'));
  return card;
}
function render({format, quality, folder, notice, jobs, picking, queuePaused=false}) {
  el('choose').disabled = picking;
  el('choose').textContent = picking ? 'Fenêtre ouverte…' : 'Choisir…';
  el('format').value = format || 'mp4';
  el('extension').textContent='.'+el('format').value;
  el('quality').value = quality;
  el('folder').textContent = folder || 'Aucun dossier choisi';
  el('notice').textContent = notice || feedback;
  el('start').disabled = trackPanel.loading || !url || !folder || jobs.some(j => j.url === url && ['capturing','active','queued','finalizing'].includes(j.state));
  el('live').textContent=tiktokTab ? '● Enregistrer l’onglet LIVE TikTok' : '● Enregistrer le direct';
  el('live').disabled=tiktokTab ? !folder || jobs.some(j=>j.state==='capturing') : el('start').disabled || !videoURL(url);
  el('capturehint').hidden=!tiktokTab;
  const canRecord = playbackAvailable();
  el('yt-playback').hidden = !canRecord;
  el('save-playback').disabled = !canRecord || busy || !folder || jobs.some(j => j.state === 'capturing' ||
    (j.url === url && ['active','queued'].includes(j.state)));
  if (canRecord && offeredFor !== url) {
    const latest = jobs.findLast(j => j.url === url);
    if (latest?.state === 'error' && latest.errorCode === 'youtube_age_required') showPlayback(url);
  }
  if (/\/live$/.test(url) || trackPanel.live) el('start').disabled=true;
  if (!tiktokTab && trackPanel.live === false) el('live').disabled=true;
  el('clear').hidden = !jobs.some(j => ['done','error','cancelled'].includes(j.state));
  const active = jobs.filter(j => ['capturing','active','queued','finalizing'].includes(j.state));
  const past = jobs.filter(j => !['capturing','active','queued','finalizing'].includes(j.state)).reverse();
  const cards=[], byBatch=new Map();
  const skipped=jobs.filter(j=>j.state==='skipped');
  if (!skipped.length) onlySkipped=false;
  el('queue-controls').hidden=!active.length && !queuePaused && !skipped.length;
  el('queue-toggle').textContent=queuePaused?'Reprendre la file':'Pause';
  el('queue-toggle').onclick=()=>action(queuePaused?'queue-resume':'queue-pause');
  el('queue-status').textContent=queuePaused?'File en pause':'';
  el('show-skipped').hidden=!skipped.length;
  el('show-skipped').textContent=onlySkipped?'Toute la file':'À reprendre ('+skipped.length+')';
  for (const j of jobs) if (j.batch) {
    if (!byBatch.has(j.batch)) byBatch.set(j.batch,[]);
    byBatch.get(j.batch).push(j);
  }
  for (const [batch,rows] of byBatch) if (!onlySkipped && (rows.length>1 || rows[0].profile)) {
    const block=node('div','','batch');
    if (rows[0].profile) block.append(node('span',VBProfiles.identify(rows[0].profile)?.name || 'Chaîne'));
    block.append(node('strong',rows.filter(j=>j.state==='done').length+' médias sur '+rows.length+' enregistrés'));
    if (rows.some(j=>['active','queued','skipped','reader','capturing','confirm_audio'].includes(j.state))) {
      const stop=node('button','Stopper le lot');stop.onclick=()=>action('stop-batch',undefined,{batch});block.append(stop);
    }
    if (rows.some(j=>j.state==='error')) {
      const retry=node('button','Reprendre les échecs du lot');retry.onclick=()=>action('retry-batch',undefined,{batch});block.append(retry);
    }
    cards.push(block);
  }
  const visible=onlySkipped?skipped:[...active,...past];
  el('jobs').replaceChildren(...cards,...(jobs.length ? visible.slice(0,visibleJobs).map(j=>row(j,queuePaused)) : [node('p','Aucun téléchargement.','empty')]));
  el('more-jobs').hidden=visible.length<=visibleJobs;
  xPanel.update({format,quality,folder,jobs});
}
const xPanel=createXPanel();
el('version').textContent='v'+chrome.runtime.getManifest().version;
el('more-jobs').onclick=()=>{visibleJobs+=60;previousView='';refresh();};
el('show-skipped').onclick=()=>{onlySkipped=!onlySkipped;visibleJobs=60;previousView='';refresh();};
el('open-channel').onclick=async()=>{
  try {
    const tab=await chrome.tabs.get(tabId),profile=VBProfiles.identify(tab.url);
    if (!profile || profile.base!==openedProfile?.base) throw Error('Le profil a changé. Rouvre le menu depuis la chaîne souhaitée.');
    await chrome.tabs.create({openerTabId:tabId,url:chrome.runtime.getURL('catalogue.html')+'?profile='+encodeURIComponent(profile.base)});
  } catch(error) {feedback=error.message;previousView='';await refresh();}
};
let feedback = '', busy = false, revision = 0, previousView = '';
const trackPanel = createTrackPanel(async source => {
  try { return await api({type:'tracks', url:source}); }
  catch (error) {
    if (error.code === 'youtube_age_required') showPlayback(source);
    throw error;
  }
}, () => {
  previousView=''; refresh();
});
async function refresh() {
  const current = ++revision;
  try {
    const state = await api({type:'status'});
    const view = JSON.stringify([state, feedback]);
    if (revision === current && view !== previousView) {
      render(state);
      previousView = view;
    }
  } catch (e) {
    if (revision === current) {
      previousView = '';
      el('notice').textContent=e.message;
      el('start').disabled=true;
      el('live').disabled=true;
      el('save-playback').disabled=true;
      for (const id of ['x-play','x-save']) el(id).disabled=true;
    }
  }
}
async function action(type,id,extra={}) {
  if (busy) return;
  busy=true;
  try {
    await api({type,id,url,title,...extra});
    feedback='';
  } catch (e) {feedback=e.message;}
  finally {busy=false;await refresh();}
}
el('format').onchange = () => action('format',undefined,{format:el('format').value});
el('linkform').onsubmit = e => {
  e.preventDefault();
  const candidate=videoURL(el('share').value.trim());
  if (!candidate || !new URL(candidate).hostname.endsWith('tiktok.com')) {
    feedback='Copie le lien de la vidéo avec Partager → Copier le lien dans TikTok.';
  } else {
    manual=true; url=candidate; title=candidate; el('filename').value='Vidéo TikTok'; feedback='';
    trackPanel.setSource(url);
    el('page').textContent=title; el('paste').open=false;
  }
  previousView=''; refresh();
};
el('choose').onclick = () => action('folder');
async function recordTab(kind,resumeId) {
  if (busy) return;
  busy = true;
  el('save-playback').disabled = true;
  try {
    const r = await chrome.runtime.sendMessage({type:'start',target:'capture-worker',kind,tabId,url,resumeId,filename:el('filename').value.trim()});
    if (!r?.ok) throw Error(r?.error || 'Brave a refusé la capture.');
    feedback = '';
  } catch (e) {feedback = e.message;}
  finally {busy=false; previousView=''; await refresh();}
}
el('save-playback').onclick = () => recordTab('youtube-playback');
async function enqueue(live) {
  if(live && tiktokTab) return recordTab('tiktok-live');
  if (live && manual && /tiktok\.com\//.test(url)) {
    feedback='Ouvre ce lien dans un onglet Brave puis démarre la capture depuis cet onglet.';
    previousView='';return refresh();
  }
  if (trackPanel.loading) return;
  const before = url, selected = trackPanel.choice();
  const enteredName=el('filename').value.trim();
  if (!manual && tabId) await identify();
  previousView='';
  if (selected && before !== url) {
    feedback='La vidéo en lecture a changé. Vérifie ses pistes avant de l’ajouter.'; return refresh();
  }
  if (!url) {feedback='Aucune vidéo identifiable dans cet onglet.';return refresh();}
  await action('add',undefined,{live,tracks:trackPanel.choice(),filename:before===url ? enteredName : el('filename').value.trim()});
}
el('start').onclick = () => xPanel.enabled ? xPanel.one() : enqueue(false);
el('live').onclick = () => enqueue(true);
el('clear').onclick = () => action('clear');
el('quality').onchange = () => action('quality',undefined,{quality:el('quality').value});
el('pathform').onsubmit = e => {
  e.preventDefault();
  action('path',undefined,{folder:el('path').value});
};
async function identify() {
  const tab=await chrome.tabs.get(tabId);
  openedProfile=VBProfiles.identify(tab.url);
  el('channel-tools').hidden=!/^https:\/\/(?:(?:www|m)\.)?(?:youtube|tiktok|twitter|x)\.com\//i.test(tab.url || '');
  el('open-channel').disabled=!openedProfile;
  el('channel-hint').textContent=openedProfile?openedProfile.service+' · '+openedProfile.name:'Ouvre la page du profil ou de la chaîne pour sélectionner ses médias.';
  if (await xPanel.identify(tab)) return;
  tiktokTab=/^https:\/\/(?:www\.|m\.)?tiktok\.com\//i.test(tab.url || '');
  url=videoURL(tab.url); title=tab.title || 'Vidéo';
  if (/^https:\/\/(?:www\.|m\.)?tiktok\.com\//i.test(tab.url || '') && !url?.endsWith('/live')) {
    try {
      const [found]=await chrome.scripting.executeScript({target:{tabId},world:'MAIN',func:visibleTikTok});
      const item=found?.result;
      if (item && (!url || !item.media)) {
        const detected=videoURL(item.url) || (item.media ? item.url : '');
        if (detected) {url=detected;title=item.title;}
      }
    } catch { /* La page individuelle reste utilisable pendant son chargement. */ }
  }
  const previousSource=el('filename').dataset.source;
  if (previousSource!==url || !el('filename').value) {
    el('filename').dataset.source=url || '';
    el('filename').value=url ? title.replace(/[/\\:\x00-\x1f]/g,' ').replace(/^\.+/,'').trim().slice(0,48) || 'Vidéo' : '';
  }
  el('page').textContent=url ? title : 'Ouvre une vidéo YouTube, TikTok ou X.com dans cet onglet.';
  trackPanel.setSource(url);
}
(async () => {
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  tabId=tab.id;
  try {await identify();} catch (e) {feedback=e.message;}
  await refresh();
  async function poll() {await refresh();setTimeout(poll,850);}
  setTimeout(poll,850);
})();
