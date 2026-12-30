importScripts('url.js');
importScripts('profiles.js');
importScripts('profile-reader.js');
const recorderPage = 'recorder.html';
let creating, starting;

async function recorderExists() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes:['OFFSCREEN_DOCUMENT'], documentUrls:[chrome.runtime.getURL(recorderPage)]
  });
  return contexts.length > 0;
}
async function ensureRecorder() {
  if (!await recorderExists()) {
    creating ||= chrome.offscreen.createDocument({
      url:recorderPage, reasons:['USER_MEDIA'], justification:'Enregistrer la lecture de l’onglet choisi dans Brave.'
    }).finally(() => creating = null);
    await creating;
  }
}

// Injecté uniquement au clic dans le document principal. Les seuls renseignements
// transmis sont l’état du lecteur et la fin de la lecture.
function guardYouTube(expectedId, key) {
  function sameVideo() {
    const page = new URL(location.href);
    const id = page.pathname === '/watch' ? page.searchParams.get('v') :
      /^\/(?:shorts|live)\/([\w-]{11})\/?$/.exec(page.pathname)?.[1];
    return id === expectedId;
  }
  if (!sameVideo()) return 'La vidéo a changé. Rouvre le panneau sur la vidéo souhaitée.';
  const root = location.pathname.startsWith('/shorts/')
    ? document.querySelector('ytd-reel-video-renderer[is-active], ytm-reel-item-renderer[is-active], #shorts-player')
    : document.querySelector('ytd-watch-flexy:not([hidden]) #movie_player') ||
      document.querySelector('#movie_player') || document.querySelector('ytm-player, ytd-player');
  if (!root || root.closest('[hidden], [aria-hidden="true"]') || root.matches('.ytp-error')) {
    return 'Ouvre le lecteur YouTube et valide les étapes affichées avant de lancer la vidéo.';
  }
  const watchId = root.closest('ytd-watch-flexy[video-id]')?.getAttribute('video-id');
  if (watchId && watchId !== expectedId) return 'Le lecteur change de vidéo. Attends son démarrage et réessaie.';
  const players = root.querySelectorAll('video');
  let video, biggest = 0;
  for (const candidate of players) {
    if (getComputedStyle(candidate).visibility !== 'visible') continue;
    const r = candidate.getBoundingClientRect();
    const area = Math.max(0, Math.min(innerWidth, r.right) - Math.max(0, r.left)) *
                 Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(0, r.top));
    if (area > biggest) { video = candidate; biggest = area; }
  }
  if (video?.mediaKeys) return 'Ce lecteur utilise un contenu protégé. L’enregistrement est indisponible.';
  if (!video || video.paused || video.ended || video.readyState < 2 || !video.videoWidth) {
    return 'Lance la vidéo dans YouTube et valide la confirmation d’âge si elle apparaît. Quand l’image joue, réessaie.';
  }
  if (video.closest('.ad-showing, .ad-interrupting')) return 'Attends le début de la vidéo après l’annonce, puis réessaie.';
  const listeners = new AbortController();
  const options = {signal:listeners.signal};
  let previousTime = video.currentTime;
  function clear() {
    listeners.abort();
    clearInterval(timer);
    chrome.runtime.onMessage.removeListener(onRelease);
  }
  function stop() {
    clear();
    chrome.runtime.sendMessage({target:'capture-worker',type:'ended',key}).catch(() => {});
  }
  let held=false;
  function onRelease(m,sender,reply) {
    if (m.target!=='playback-guard' || m.key!==key) return;
    if (m.type!=='hold') {clear();return;}
    if (m.paused) {held=!video.paused;video.pause();reply({ok:true});return;}
    if (!held) {reply({ok:true});return;}
    held=false;
    video.play().then(()=>reply({ok:true}),()=>reply({ok:false}));
    return true;
  }
  const timer = setInterval(() => {
    if (!sameVideo() || !video.isConnected || video.mediaKeys || video.ended) stop();
  }, 750);
  if (location.pathname.startsWith('/shorts/') || video.loop) {
    video.addEventListener('timeupdate', () => {
      const edge = Math.min(1, video.duration / 3);
      if (previousTime >= video.duration - edge && video.currentTime < edge) stop();
      previousTime = video.currentTime;
    }, options);
  }
  video.addEventListener('ended', stop, options);
  video.addEventListener('encrypted', stop, options);
  video.addEventListener('waitingforkey', stop, options);
  window.addEventListener('pagehide', stop, options);
  chrome.runtime.onMessage.addListener(onRelease);
  return '';
}

function releaseGuard(tabId, key) {
  return chrome.tabs.sendMessage(tabId, {target:'playback-guard',key}).catch(() => {});
}

async function start(m) {
  if (starting) throw Error('Un enregistrement est en cours de démarrage.');
  const kind = m.kind || 'tiktok-live';
  const youtube = kind === 'youtube-playback';
  const onX = kind === 'x-live' || kind === 'x-playback';
  const attempt = {tabId:m.tabId, key:crypto.randomUUID(), left:false};
  starting = attempt;
  let ready = false;
  try {
    const tab = await chrome.tabs.get(m.tabId);
    if (!tab.active) throw Error('Rouvre le panneau dans l’onglet à enregistrer.');
    let source;
    if (youtube) {
      source = videoURL(tab.url);
      if (!source?.startsWith('https://www.youtube.com/watch?v=') || source !== m.url)
        throw Error('La vidéo YouTube a changé. Rouvre le panneau sur la vidéo souhaitée.');
    } else if (onX) {
      if (!/^https:\/\/(?:www\.)?(?:x|twitter)\.com\//i.test(tab.url || '') || !m.media || m.url !== m.media.post)
        throw Error('Rouvre la publication dans le même onglet X.com.');
      if (tab.mutedInfo?.muted && !(m.media.audio==='no' && m.media.allowSilent))
        throw Error('Réactive le son de l’onglet X.com dans Brave avant de lancer sa capture.');
      source = m.media.post;
    } else {
      if (kind !== 'tiktok-live' || !/^https:\/\/(?:www\.|m\.)?tiktok\.com\//.test(tab.url || ''))
        throw Error('Ouvre le direct dans l’onglet TikTok actif.');
      source = tab.url.split(/[?#]/)[0];
    }
    attempt.source = youtube ? source : '';
    if (await recorderExists()) {
      const state = await chrome.runtime.sendMessage({target:'recorder',type:'status'});
      if (state?.active) throw Error('Un onglet est déjà en cours d’enregistrement.');
    }
    if (youtube) {
      const [checked] = await chrome.scripting.executeScript({
        target:{tabId:tab.id}, func:guardYouTube, args:[new URL(source).searchParams.get('v'),attempt.key]
      });
      if (checked?.result !== '') throw Error(checked?.result || 'Le lecteur YouTube est indisponible.');
    }
    if (onX) {
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['x-page.js']});
      const [checked]=await chrome.scripting.executeScript({target:{tabId:tab.id},
        func:(id,key,silent)=>globalThis.videoBraveX.arm(id,key,silent),
        args:[m.media.key,attempt.key,m.media.audio==='no' && m.media.allowSilent===true]});
      if (checked?.result!=='') throw Error(checked?.result || 'Le lecteur X.com est indisponible.');
    }
    await ensureRecorder();
    if (attempt.left) throw Error('La lecture ou l’onglet a changé avant le démarrage.');
    const streamId = await chrome.tabCapture.getMediaStreamId({targetTabId:tab.id});
    if (attempt.left) throw Error('La lecture ou l’onglet a changé avant le démarrage.');
    const result = await chrome.runtime.sendMessage({
      target:'recorder',type:'begin',kind,key:attempt.key,streamId,tabId:tab.id,
      title:onX ? m.media.name : tab.title || (youtube ? 'Lecture YouTube' : 'TikTok LIVE'),url:source,
      media:m.media,stopAt:m.stopAt,resumeId:m.resumeId,filename:m.filename
    });
    if (!result?.ok) throw Error(result?.error || 'Le démarrage de l’enregistrement a échoué.');
    if (attempt.left) {
      await stopOnNavigation(tab.id, attempt.key);
      throw Error('La lecture ou l’onglet a changé pendant le démarrage.');
    }
    ready = true;
    if (!youtube && !onX) {
      await chrome.scripting.executeScript({target:{tabId:tab.id},args:[attempt.key],func:key=>{
        const playing=[...document.querySelectorAll('video')].filter(v=>!v.paused && !v.ended);
        const video=playing.sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
        if(video)video.addEventListener('ended',()=>chrome.runtime.sendMessage({target:'capture-worker',type:'ended',key}).catch(()=>{}),{once:true});
      }}).catch(()=>{});
    }
  } finally {
    if ((youtube || onX) && !ready) await releaseGuard(attempt.tabId, attempt.key);
    starting = null;
  }
}
async function stopOnNavigation(tabId, key, nextVideo, note='Onglet quitté. Partie reçue conservée.') {
  if (starting?.tabId === tabId && (!key || key === starting.key) && !(nextVideo && nextVideo === starting.source))
    starting.left = true;
  if (await recorderExists()) {
    await chrome.runtime.sendMessage({target:'recorder',type:'leave',tabId,key,nextVideo,note}).catch(()=>{});
  }
}
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (m.target !== 'capture-worker') return;
  if (m.type === 'ended' && sender.tab) {
    stopOnNavigation(sender.tab.id, m.key, undefined, String(m.note || '').slice(0,250)).then(() => reply({ok:true}), () => reply({ok:false}));
    return true;
  }
  if (m.type==='hold' && sender.url===chrome.runtime.getURL(recorderPage)) {
    chrome.tabs.sendMessage(m.tabId,{target:'playback-guard',type:'hold',key:m.key,paused:m.paused})
      .then(reply,()=>reply({ok:false}));
    return true;
  }
  if (m.type === 'released' && sender.url === chrome.runtime.getURL(recorderPage)) {
    releaseGuard(m.tabId, m.key).then(() => reply({ok:true}));
    return true;
  }
  if (m.type !== 'start' || sender.url !== chrome.runtime.getURL('popup.html')) return;
  start(m).then(() => reply({ok:true}), e => reply({error:e.message}));
  return true;
});
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.status === 'loading') stopOnNavigation(id);
  else if (change.url) stopOnNavigation(id, undefined, videoURL(change.url));
});
chrome.tabs.onRemoved.addListener(id => stopOnNavigation(id));
