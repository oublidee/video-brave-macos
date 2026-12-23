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
const names = {capturing:'Enregistrement',active:'En cours',queued:'En attente',done:'Terminé',error:'Échec',cancelled:'Annulé'};
function row(j) {
  const card = node('article'), controls = node('div','','controls');
  card.append(node('strong',j.title || j.url));
  if (j.tracks) {
    const audio = j.tracks.audio.map(code => code.replace(/-desc$/, ' (audiodescription)')).join(', ') || 'automatique';
    const subs = j.tracks.subs.map(key => key.replace('source:', '').replace('auto:', '') +
      (key.startsWith('auto:') ? ' (auto)' : '')).join(', ') || 'aucun';
    card.append(node('p', 'Audio · '+audio+'  /  Sous-titres · '+subs, 'track-summary'));
  }
  const percent = j.percent == null ? '' : ' · '+Math.round(j.percent)+' %';
  controls.append(node('span',names[j.state]+(j.state === 'active' ? percent : ''),'state'));
  const cmd = {capturing:['Annuler','cancel'],active:['Annuler','cancel'],queued:['Retirer','cancel'],done:['Afficher dans le Finder','reveal'],error:['Réessayer','retry'],cancelled:['Relancer','retry']}[j.state];
  if ((j.state==='active' || j.state==='capturing') && (j.browserCapture || j.live) && j.recording) {
    const stop=node('button','Terminer et garder');
    stop.onclick=()=>action('finish',j.id);
    controls.append(stop);
  }
  if (j.errorCode === 'youtube_age_required' && j.state === 'error' && j.url === url && playbackAvailable()) {
    const option = node('button','Voir l’option de lecture');
    option.onclick = () => {showPlayback(j.url); el('save-playback').focus();};
    controls.append(option);
  } else if (cmd && !(j.browserCapture && j.state==='cancelled')) {
    const button = node('button',cmd[0]);
    button.onclick = () => {
      if(cmd[1]==='retry' && j.live && !j.browserCapture && /tiktok\.com\//.test(j.url)) {
        if(tiktokTab) return enqueue(true);
        feedback='Ouvre le LIVE dans TikTok puis clique sur Enregistrer l’onglet LIVE TikTok.';
        previousView='';return refresh();
      }
      return action(cmd[1],j.id);
    };
    controls.append(button);
  }
  if(j.state==='capturing') controls.append(node('span',((j.bytes || 0)/1048576).toFixed(1)+' Mo'));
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
function render({format, quality, folder, notice, jobs, picking}) {
  el('choose').disabled = picking;
  el('choose').textContent = picking ? 'Fenêtre ouverte…' : 'Choisir…';
  el('format').value = format || 'mp4';
  el('quality').value = quality;
  el('folder').textContent = folder || 'Aucun dossier choisi';
  el('notice').textContent = notice || feedback;
  el('start').disabled = trackPanel.loading || !url || !folder || jobs.some(j => j.url === url && ['capturing','active','queued'].includes(j.state));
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
  el('clear').hidden = !jobs.some(j => !['capturing','active','queued'].includes(j.state));
  const active = jobs.filter(j => ['capturing','active','queued'].includes(j.state));
  const past = jobs.filter(j => !['capturing','active','queued'].includes(j.state)).reverse();
  el('jobs').replaceChildren(...(jobs.length ? [...active,...past].map(row) : [node('p','Aucun téléchargement.','empty')]));
}
let feedback = '', busy = false, revision = 0, previousView = '';
const config = fetch('connexion.json').then(r => {
  if (!r.ok) throw Error('Charge le dossier Extension installé par Installer.command 1.5.1.');
  return r.json();
});
async function api(message) {
  const {port,token} = await config;
  let r;
  try {
    r = await fetch('http://127.0.0.1:'+port+'/video', {
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      credentials:'omit',redirect:'error',cache:'no-store',body:JSON.stringify(message),
      signal:AbortSignal.timeout(message.type === 'tracks' ? 80000 : 4500)
    });
  } catch {
    throw Error(message.type === 'tracks' ? 'L’analyse n’a pas abouti. Vérifie la connexion et réessaie.' :
      'Le service Vidéo Brave 1.5.1 ne répond pas. Relance Installer.command de la version 1.5.1 puis recharge l’extension.');
  }
  if (r.status === 403) throw Error('Connexion refusée. Recharge Vidéo Brave dans brave://extensions.');
  const data = await r.json();
  if (!r.ok) {
    const error = Error(data.error || 'Erreur de communication.');
    error.code = data.code;
    throw error;
  }
  if (message.type === 'status' && data.version !== chrome.runtime.getManifest().version)
    throw Error('Les versions du service et de l’extension diffèrent. Relance Installer.command 1.5.1, puis recharge la carte dans Brave.');
  return data;
}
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
    manual=true; url=candidate; title=candidate; feedback='';
    trackPanel.setSource(url);
    el('page').textContent=title; el('paste').open=false;
  }
  previousView=''; refresh();
};
el('choose').onclick = () => action('folder');
async function recordTab(kind) {
  if (busy) return;
  busy = true;
  el('save-playback').disabled = true;
  try {
    const r = await chrome.runtime.sendMessage({type:'start',target:'capture-worker',kind,tabId,url});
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
  if (!manual && tabId) await identify();
  previousView='';
  if (selected && before !== url) {
    feedback='La vidéo en lecture a changé. Vérifie ses pistes avant de l’ajouter.'; return refresh();
  }
  if (!url) {feedback='Aucune vidéo identifiable dans cet onglet.';return refresh();}
  await action('add',undefined,{live,tracks:trackPanel.choice()});
}
el('start').onclick = () => enqueue(false);
el('live').onclick = () => enqueue(true);
el('clear').onclick = () => action('clear');
el('quality').onchange = () => action('quality',undefined,{quality:el('quality').value});
el('pathform').onsubmit = e => {
  e.preventDefault();
  action('path',undefined,{folder:el('path').value});
};
async function identify() {
  const tab=await chrome.tabs.get(tabId);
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
  el('page').textContent=url ? title : 'Lance la lecture de la vidéo TikTok puis rouvre le panneau.';
  trackPanel.setSource(url);
}
(async () => {
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  tabId=tab.id;
  await identify();
  await refresh();
  async function poll() {await refresh();setTimeout(poll,850);}
  setTimeout(poll,850);
})();
