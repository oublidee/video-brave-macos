function videoURL(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return '';
    const host = u.hostname;
    let id;
    if (['www.youtube.com','youtube.com','m.youtube.com'].includes(host)) {
      if (/^\/(?:@[\w.-]+|channel\/[\w-]+)\/live\/?$/.test(u.pathname)) return 'https://www.youtube.com'+u.pathname.replace(/\/$/,'');
      id = u.pathname === '/watch' ? u.searchParams.get('v') : u.pathname.match(/^\/(?:shorts|live)\/([^/]+)\/?$/)?.[1];
    } else if (host === 'youtu.be') {
      id = u.pathname.slice(1);
    } else if (['www.tiktok.com','tiktok.com','m.tiktok.com'].includes(host)) {
      if (/^\/@[\w.-]+\/live\/?$/.test(u.pathname)) return 'https://www.tiktok.com'+u.pathname.replace(/\/$/,'');
      if (/^\/(?:@[\w.-]*|share)\/video\/\d+\/?$/.test(u.pathname))
        return 'https://www.tiktok.com'+u.pathname.replace('/@/','/share/').replace(/\/$/,'');
      if (/^\/t\/[A-Za-z0-9]+\/?$/.test(u.pathname)) return 'https://www.tiktok.com'+u.pathname;
      const modal=u.searchParams.get('modal_id');
      if (/^\d{15,22}$/.test(modal || '')) return 'https://www.tiktok.com/share/video/'+modal;
    } else if (['vm.tiktok.com','vt.tiktok.com'].includes(host) && /^\/[A-Za-z0-9]+\/?$/.test(u.pathname)) {
      return u.origin+u.pathname;
    }
    return /^[\w-]{11}$/.test(id || '') ? 'https://www.youtube.com/watch?v=' + id : '';
  } catch { return ''; }
}

// Exécutée au clic, dans la page pour lire les métadonnées associées au lecteur.
function visibleTikTok() {
  const players = [...document.querySelectorAll('video')].map(video => {
    const r=video.getBoundingClientRect();
    const area=Math.max(0, Math.min(innerWidth,r.right)-Math.max(0,r.left)) *
      Math.max(0, Math.min(innerHeight,r.bottom)-Math.max(0,r.top));
    return {video,area};
  }).filter(x=>x.area>0).sort((a,b)=>Number(a.video.paused)-Number(b.video.paused) || b.area-a.area);
  if (!players.length) return null;
  const {video,area}=players[0];
  if (players[1]?.area===area && players[1].video.paused===video.paused) return null;
  const post = (id,author,desc) => {
    if (!/^\d{15,22}$/.test(id || '')) return null;
    const prefix=/^[\w.-]+$/.test(author || '') ? '@'+author : 'share';
    return {url:'https://www.tiktok.com/'+prefix+'/video/'+id,title:String(desc || 'TikTok · '+id).slice(0,160)};
  };
  const mediaSources=[video.currentSrc,video.src,...[...video.querySelectorAll('source')].map(s=>s.src)].filter(Boolean);
  let author='',description='';
  for (let box=video;box && box!==document.body;box=box.parentElement) {
    if (box.querySelectorAll('video').length>1) break;
    for (const attr of ['data-item-id','data-aweme-id','data-video-id','data-e2e-vid','data-id']) {
      const item=post(box.getAttribute(attr));
      if (item) return item;
    }
    const identified=post(box.id?.match(/(?:item|video)[-_](\d{15,22})(?:$|[-_])/i)?.[1]);
    if (identified) return identified;
    author ||= box.querySelector('a[href*="/@"]')?.href.match(/tiktok\.com\/@([\w.-]+)\/?(?:[?#]|$)/)?.[1] || '';
    description ||= box.querySelector('[data-e2e="video-desc"],[data-e2e="browse-video-desc"]')?.textContent.trim() || '';
    const fiberKey=Object.keys(box).find(k=>k.startsWith('__reactFiber$'));
    for (let f=box[fiberKey],i=0;f && i<12;f=f.return,i++) {
      if (f.stateNode?.nodeType===1 && !box.contains(f.stateNode) && f.stateNode.querySelectorAll('video').length>1) break;
      const keyed=post(f.key);
      if (keyed) return keyed;
      const p=f.memoizedProps;
      for (const item of [p?.item,p?.itemData,p?.itemInfo,p?.awemeInfo,p?.videoItem,p?.itemInfo?.itemStruct,p?.aweme,p?.itemStruct,p?.videoData,p?.data?.item,p?.data]) {
        if (!item || Array.isArray(item) || (!item.video && !item.aweme_id)) continue;
        const found=post(item.id || item.aweme_id,item.author?.uniqueId || item.author?.unique_id,item.desc);
        if(found) return found;
      }
    }
    const links=[...box.querySelectorAll('a[href]')].map(a=>a.href)
      .filter(h=>/^https:\/\/(?:www\.)?tiktok\.com\/@[\w.-]+\/(?:video\/\d+|live)(?:[/?#]|$)/.test(h));
    const urls=[...new Set(links.map(h=>h.split(/[?#]/)[0]))];
    if(urls.length===1) return {url:urls[0],title:urls[0].replace('https://www.tiktok.com/','')};
  }
  // Associer les données initiales à ce lecteur par l’adresse du média ou par auteur et légende.
  const indexed=window.__videoBraveFindPlaying?.(mediaSources,author,description);
  if (indexed) {
    const match=post(indexed.id,indexed.author,indexed.title);
    if (match) return match;
  }
  const candidates=new Map();
  for (const id of ['__UNIVERSAL_DATA_FOR_REHYDRATION__','SIGI_STATE']) {
    const raw=document.getElementById(id)?.textContent;
    if (!raw || raw.length>8000000) continue;
    let data;
    try {data=JSON.parse(raw);} catch {continue;}
    const pending=[data];
    while(pending.length) {
      const obj=pending.pop();
      if (!obj || typeof obj!=='object') continue;
      if (obj.video && obj.id) {
        const name=obj.author?.uniqueId || obj.author;
        const item=post(obj.id,name,obj.desc);
        const sources=[obj.video.playAddr,obj.video.downloadAddr].flatMap(s=>typeof s==='string'?[s]:s?.urlList || []);
        if (item && (sources.some(s=>mediaSources.includes(s)) || (author && author===name && description && description===obj.desc)))
          candidates.set(String(obj.id),item);
      }
      for (const child of Object.values(obj)) if (child && typeof child==='object') pending.push(child);
    }
  }
  if(candidates.size===1) return candidates.values().next().value;
  for (const src of mediaSources) {
    if (!src?.startsWith('https://')) continue;
    const u=new URL(src);
    const identified=post(u.searchParams.get('item_id') || u.searchParams.get('aweme_id'));
    if (identified) return identified;
    const tiktokVideo=/\.tiktok\.com$/.test(u.hostname) && /^\/(?:video\/tos|aweme\/v1\/play)\//.test(u.pathname);
    if (!u.port && !u.username && !u.password && (tiktokVideo || /\.(?:tiktokcdn(?:-us|-eu)?\.com|tiktokv(?:-us)?\.com)$/.test(u.hostname)))
      return {url:u.href,title:'Vidéo TikTok en lecture',media:true};
  }
  return null;
}
