/* Ce lecteur ne s’active que sur demande du catalogue, dans sa propre page de consultation. */
(() => {
  const clean=s=>String(s || '').replace(/\s+/g,' ').trim();
  const ignore='aside,[role="complementary"],nav,[hidden],ytd-reel-shelf-renderer,ytd-ad-slot-renderer';
  function ytURL(raw) {
    try {
      const u=new URL(raw,location.href);
      if (u.protocol!=='https:' || !['youtube.com','www.youtube.com','m.youtube.com'].includes(u.host)) return null;
      const id=u.pathname==='/watch' ? u.searchParams.get('v') : /^\/(?:shorts|live)\/([\w-]{11})\/?$/.exec(u.pathname)?.[1];
      return /^[\w-]{11}$/.test(id || '') ? 'https://www.youtube.com/watch?v='+id : null;
    } catch {return null;}
  }
  function ytPhoto(raw) {
    try {const u=new URL(raw);return u.protocol==='https:' && !u.username && !u.password &&
      ['yt3.ggpht.com','yt3.googleusercontent.com','lh3.googleusercontent.com','lh4.googleusercontent.com'].includes(u.host) ? u.href : '';} catch {return '';}
  }
  const videoCard='ytd-rich-item-renderer,ytd-grid-video-renderer,yt-lockup-view-model,ytm-shorts-lockup-view-model,ytm-shorts-lockup-view-model-v2,ytm-rich-item-renderer,ytm-video-with-context-renderer';
  const headingLink='a#video-title,a#video-title-link,a.ytLockupMetadataViewModelTitle,h3 a[href],h4 a[href],[role="heading"] a[href]';
  const badgeSelector='[overlay-style],ytd-badge-supported-renderer,ytd-thumbnail-overlay-time-status-renderer,yt-thumbnail-overlay-badge-view-model,yt-thumbnail-badge-view-model,.yt-badge-shape,[class*="badge-shape"]';
  const actionTitle=/^(?:tout lire|lire tout|play all|shuffle all|tout regarder|watch later|à regarder plus tard|regarder plus tard|lire la vidéo|play video|en direct|live now|shorts?|menu|more actions|autres actions)$/i;
  const durationText=/^(?:(\d{1,3}):([0-5]\d):([0-5]\d)|(\d{1,4}):([0-5]\d))$/;
  function usableTitle(raw,semantic=false) {
    const value=clean(raw);
    if (!value || actionTitle.test(value) || /^\d[\d\s.,]*\s*(?:[kmb]\s*)?(?:vues?|views?|spectateurs?)$/i.test(value)) return '';
    if (!semantic && (durationText.test(value) || /^\d{1,3}(?:\s+\d{2}){1,2}$/.test(value) || /^\d+(?:[.,]\d+)?\s*(?:heures?|minutes?|secondes?|hours?|seconds?)(?:\b.*)?$/i.test(value))) return '';
    return value;
  }
  function activeYoutubeSection(grid) {
    const tabs='[role="tab"][aria-selected="true"],tp-yt-paper-tab[aria-selected="true"]';
    for (const tab of grid.querySelectorAll(tabs)) {
      if (tab.closest('[hidden]')) continue;
      const label=clean(tab.getAttribute('tab-title') || tab.getAttribute('aria-label') || tab.textContent).toLowerCase();
      for (const [section,pattern] of Object.entries({
        featured:/^(accueil|home)$/, videos:/^(vidéos|videos)$/, shorts:/^shorts$/,
        streams:/^(en direct|live|directs|diffusions en direct|live streams)$/, posts:/^(publications|posts|communauté|community)$/,
        playlists:/^(playlists|listes de lecture)$/
      })) if (pattern.test(label)) return section;
      const href=tab.getAttribute('href') || tab.querySelector('a[href]')?.getAttribute('href');
      if (href) {
        try {const u=new URL(href,location.href);if (VBProfiles.identify(u.href)) return u.pathname.split('/').pop()==='community'?'posts':u.pathname.split('/').pop();} catch {}
      }
    }
    return '';
  }
  function cardDetails(card,section) {
    const badges=[...card.querySelectorAll(badgeSelector)];
    const values=badges.flatMap(n=>[n.getAttribute('overlay-style'),n.getAttribute('aria-label'),clean(n.textContent)]).filter(Boolean);
    const time=values.map(v=>durationText.exec(v.trim())).find(Boolean);
    const duration=time ? (time[1] ? Number(time[1])*3600+Number(time[2])*60+Number(time[3]) : Number(time[4])*60+Number(time[5])) : null;
    const upcoming=values.some(v=>/^(?:upcoming|à venir|programmée?|scheduled|notify me|me rappeler)$|^(?:premieres? (?:in|on)|première le)\s/i.test(v));
    const live=values.some(v=>/^(?:live|live now|en direct)$/i.test(v)) ||
      Boolean(card.querySelector('[class*="badge-shape--live"],[class*="thumbnail-live"],[class*="badge-style-type-live-now"]'));
    return {duration,kind:upcoming?'scheduled':live?'live':section==='shorts'?'short':section==='streams'?'replay':'video',protected:upcoming};
  }
  function videoTitle(anchor,card,url) {
    const semantic=[...card.querySelectorAll(headingLink)].filter(n=>ytURL(n.getAttribute('href'))===url);
    if (anchor.matches(headingLink)) semantic.unshift(anchor);
    for (const n of semantic) {
      const title=usableTitle(n.getAttribute('title') || n.textContent,true);
      if (title) return {title,rank:3};
    }
    // Certains Shorts ont un seul lien et un titre à côté de la vignette.
    if ([...card.querySelectorAll('a[href]')].every(a=>!ytURL(a.getAttribute('href')) || ytURL(a.getAttribute('href'))===url)) {
      const shortTitle=card.querySelector('[class*="shortsLockupViewModelHostMetadataTitle"],[class*="shortsLockupViewModelHostOutsideMetadataTitle"]');
      const title=usableTitle(shortTitle?.getAttribute('title') || shortTitle?.textContent,true);
      if (title) return {title,rank:3};
    }
    const titled=usableTitle(anchor.getAttribute('title'));
    if (titled) return {title:titled,rank:2};
    const aria=usableTitle(anchor.getAttribute('aria-label'));
    if (aria && !/\b(?:vues?|views?|secondes?|seconds?|minutes?|hours?|heures?)\s*$/i.test(aria)) return {title:aria,rank:1};
    const label=!anchor.querySelector(badgeSelector) && usableTitle(anchor.textContent);
    return {title:label || '',rank:label?1:0};
  }
  const titleCache=new Map();
  const postImages=new Map();
  function publishedImages(card,url,title,items,canAdvance) {
    let state=postImages.get(url);
    if (!state) {state={slots:new Map(),visited:new Set(),signature:null,clickedAt:0,waitingSince:null};postImages.set(url,state);}
    const galleries='ytd-post-multi-image-renderer,yt-image-carousel-view-model,ytd-backstage-image-renderer,yt-image-preview-view-model';
    const photos=card.querySelectorAll(galleries.split(',').map(s=>s+' img').join(','));
    const visible=[];
    let missing=false;
    for (const img of photos) {
      const asset=[img.getAttribute('src'),img.currentSrc,img.getAttribute('data-src'),img.getAttribute('data-thumb'),
        ...(img.getAttribute('srcset') || '').split(',').map(s=>s.trim().split(/\s+/)[0])].map(ytPhoto).find(Boolean);
      if (!asset) {missing=true;continue;}
      const u=new URL(asset), identity=u.origin+u.pathname.replace(/=(?:w\d+|s\d+).*$/,'');
      visible.push(identity);
      if (!state.slots.has(identity)) state.slots.set(identity,state.slots.size+1);
      const slot=state.slots.get(identity), key=url+'#'+slot;
      items.set(key,{key,url,kind:'photo',asset,slot,name:title+' - '+slot});
    }
    if (missing && state.waitingSince===null) state.waitingSince=Date.now();
    if (!missing) state.waitingSince=null;
    if (missing && Date.now()-state.waitingSince<2200) return true;
    if (!canAdvance) return false;
    const carousel=card.querySelector('ytd-post-multi-image-renderer,yt-image-carousel-view-model');
    const next=carousel && [...carousel.querySelectorAll('button,[role="button"]')].find(n=>
      !n.disabled && !n.closest('[hidden],[disabled],[aria-disabled="true"]') && n.getClientRects().length &&
      /^(?:suivant(?:e)?|(?:image|photo) suivante|next(?: (?:photo|image|slide))?)$/i.test(clean(n.getAttribute('aria-label') || n.title || n.innerText)));
    if (!next || !visible.length) return false;
    const signature=JSON.stringify(visible);
    if (state.signature!==signature) {
      if (state.visited.has(signature)) return false;
      state.visited.add(signature);
      state.signature=signature;state.clickedAt=Date.now();next.click();
      return true;
    }
    return Date.now()-state.clickedAt<2000;
  }
  async function completeTitles(rows) {
    const missing=rows.filter(row=>row.titleRank===0 && !titleCache.has(row.url));
    await Promise.all(missing.slice(0,4).map(async row=>{
      titleCache.set(row.url,'');
      try {
        const endpoint=new URL('/oembed',location.origin);
        endpoint.searchParams.set('url',row.url);endpoint.searchParams.set('format','json');
        const response=await fetch(endpoint,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(3500)});
        if (response.ok) titleCache.set(row.url,usableTitle((await response.json()).title,true));
      } catch {}
    }));
    for (const row of rows) {
      const title=titleCache.get(row.url);
      if (!row.titleRank && title) {row.titleRank=3;row.name=VBProfiles.safeName(title,row.name,120);}
    }
    return missing.length>4;
  }
  function youtube(section) {
    const grid=document.querySelector('ytd-browse[page-subtype="channels"]:not([hidden])') || document.querySelector('ytm-browse,main,ytd-browse:not([hidden])') || document;
    const items=new Map(), markers=new Set();
    let holdScroll=false;
    const active=activeYoutubeSection(grid);
    if (active && active!==section) return {unavailable:true};
    if (section==='posts') {
      for (const card of grid.querySelectorAll('ytd-backstage-post-renderer,ytd-post-renderer,ytd-backstage-post-thread-renderer')) {
        const post=card.querySelector('a[href*="/post/"]')?.href?.match(/\/post\/([\w-]{8,100})/);
        if (!post || card.closest(ignore)) continue;
        const url='https://www.youtube.com/post/'+post[1];
        if (markers.has(post[1])) continue;
        markers.add(post[1]);
        const title=VBProfiles.safeName(card.querySelector('#content-text')?.textContent,'Publication '+post[1]);
        holdScroll=publishedImages(card,url,title,items,!holdScroll) || holdScroll;
      }
    } else {
      const containers=[...grid.querySelectorAll('ytd-rich-grid-renderer,ytd-grid-renderer,ytm-rich-grid-renderer')].filter(n=>!n.closest('[hidden]'));
      const anchors=new Set((containers.length?containers:[grid]).flatMap(node=>[...node.querySelectorAll('a[href*="/watch?"],a[href*="/shorts/"],a[href*="/live/"]')]));
      for (const a of anchors) {
        const excluded=section==='shorts' ? 'aside,nav,[role="complementary"],[hidden],ytd-ad-slot-renderer' : ignore;
        if (a.closest(excluded+',ytd-playlist-renderer,ytd-grid-playlist-renderer,yt-collection-thumbnail-view-model,[role="navigation"]')) continue;
        if ([a.textContent,a.title,a.getAttribute('aria-label')].some(t=>actionTitle.test(clean(t)) && /tout lire|lire tout|play all|shuffle all|tout regarder/i.test(t))) continue;
        const url=ytURL(a.getAttribute('href'));
        if (!url) continue;
        const card=a.closest(videoCard) || a;
        if (card===a && !a.matches(headingLink) && !a.closest('h3,h4,[role="heading"]')) continue;
        const candidate=videoTitle(a,card,url), prev=items.get(url);
        markers.add(url);
        if (!prev || candidate.rank>prev.titleRank) {
          const details=cardDetails(card,section);
          items.set(url,{key:url,url,...details,duration:details.duration ?? prev?.duration ?? null,titleRank:candidate.rank,
            name:VBProfiles.safeName(candidate.title,'Vidéo YouTube '+url.slice(-11),120)});
        }
      }
    }
    return {items:[...items.values()],markers:[...markers],holdScroll};
  }
  function tiktokAlbum(url,handle,id,title) {
    const token=document.createElement('meta');
    token.setAttribute('data-post',id);token.setAttribute('data-author',handle);
    (document.head || document.documentElement).append(token);
    try {
      token.dispatchEvent(new Event('videobrave-tiktok-album',{bubbles:true}));
      const data=JSON.parse(token.getAttribute('data-album') || 'null');
      return (data?.photos || []).map(p=>({key:url+'#'+p.slot,url,kind:'photo',slot:p.slot,asset:p.asset,
        name:VBProfiles.safeName(data.title || title,'TikTok '+id)+' - '+p.slot}));
    } catch {return [];} finally {token.remove();}
  }
  function tiktok(profile, detail) {
    const items=new Map(),albums=new Set(),markers=new Set();
    if (detail) {
      const id=detail.split('/').pop();
      return {items:tiktokAlbum(detail,profile.handle,id,''),markers:[id],albums:[]};
    }
    const grid=document.querySelector('[data-e2e="user-post-item-list"],[data-e2e="user-post-list"],[id^="main-content-"],main') || document;
    for (const a of document.querySelectorAll('a[href*="/live"]')) {
      if (a.closest(ignore)) continue;
      const link=new URL(a.href);
      if (!['www.tiktok.com','m.tiktok.com','tiktok.com'].includes(link.host) ||
          link.pathname.toLowerCase().replace(/\/$/,'')!=='/'+profile.name.toLowerCase()+'/live') continue;
      const url=profile.base+'/live';
      items.set(url,{key:url,url,kind:'live',name:VBProfiles.safeName('Direct TikTok '+profile.name,'Direct TikTok')});
      markers.add(url);break;
    }
    for (const a of grid.querySelectorAll('a[href*="/video/"],a[href*="/photo/"]')) {
      if (a.closest(ignore)) continue;
      const u=new URL(a.href), match=/^\/@([\w.]+)\/(photo|video)\/(\d{1,22})\/?$/.exec(u.pathname);
      if (!['www.tiktok.com','m.tiktok.com','tiktok.com'].includes(u.host) || !match || match[1].toLowerCase()!==profile.handle.toLowerCase()) continue;
      const [,handle,type,id]=match,url=profile.base+'/'+type+'/'+id;
      markers.add(id);
      const title=a.querySelector('img')?.alt || a.getAttribute('aria-label') || a.textContent;
      const photos=tiktokAlbum(profile.base+'/photo/'+id,handle,id,title);
      if (photos.length) for (const photo of photos) items.set(photo.key,photo);
      else if (type==='photo') albums.add(url);
      else items.set(url,{key:url,url,kind:'video',name:VBProfiles.safeName(title,'TikTok '+id)});
    }
    return {items:[...items.values()],albums:[...albums],markers:[...markers]};
  }
  function surface(scope) {
    const start=scope?.querySelector('[role="listitem"],[role="article"],[data-testid="tweet"],a[href*="/status/"]') ||
      document.querySelector('[data-e2e="user-post-item-list"],[data-e2e="user-post-list"],ytd-rich-grid-renderer,ytd-item-section-renderer') ||
      scope || document.querySelector('main,[role="main"]');
    for(let n=start;n && n.nodeType===1 && n!==document.body;n=n.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight>n.clientHeight+30) return n;
    }
    return document.scrollingElement || document.documentElement;
  }
  function sample(request) {
    const profile=VBProfiles.identify(request.profile);
    if (!profile) throw Error('Profil introuvable.');
    const here=new URL(location.href), actual=VBProfiles.identify(here.href), opened=request.op==='sample-open';
    if (opened && (profile.site!=='x' || actual?.base.toLowerCase()!==profile.base.toLowerCase())) return {};
    const expected=opened?here:new URL(request.url);
    const album=VBProfiles.album(profile,request.url,true);
    const aliases=[...document.querySelectorAll('link[rel="canonical"],link[itemprop="url"],meta[property="og:url"]')]
      .map(n=>VBProfiles.identify(n.href || n.content)?.base);
    const channelId=document.querySelector('meta[itemprop="channelId"]')?.content;
    if (channelId) aliases.push('https://www.youtube.com/channel/'+channelId);
    if (album ? !VBProfiles.album(profile,here.href.split(/[?#]/)[0],true) || here.pathname.toLowerCase()!==expected.pathname.toLowerCase() : actual?.base.toLowerCase()!==profile.base.toLowerCase() &&
        !(profile.site==='youtube' && actual?.site==='youtube' && aliases.includes(profile.base))) {
      return {problem:'Le site a changé de page ou demande une connexion. Vérifie le profil dans Brave.'};
    }
    const section=expected.pathname.split('/').pop();
    const actualSection=here.pathname.split('/').filter(Boolean).pop();
    if (profile.site==='youtube' && actualSection!==section && !(section==='posts' && actualSection==='community')) return {unavailable:true};
    let scope;
    if (profile.site==='x') {
      const currentPath=here.pathname.replace(/\/$/,'').toLowerCase();
      const routeMatches=u=>u.pathname.replace(/\/$/,'').toLowerCase()===currentPath && u.searchParams.get('filter')===here.searchParams.get('filter');
      if (!routeMatches(expected) || (opened && !VBProfiles.sections(profile,request.options || {}).some(s=>routeMatches(new URL(s.url)))))
        return opened?{}:{unavailable:true};
      scope=globalThis.videoBraveX.profileScope();
    }
    const scroller=surface(scope);
    const main=scope || document.querySelector('ytd-browse[page-subtype="channels"]:not([hidden]),main,[role="main"]') || document.body;
    if (request.op==='advance' || request.op==='retry-edge') {
      if (request.op==='retry-edge') {
        const buttons=main.querySelectorAll('ytd-continuation-item-renderer button,[role="feed"] button,button[data-testid*="oad"]');
        const more=[...buttons].find(n=>n.getClientRects().length && !n.disabled && /^(?:load more(?: posts| videos| media)?|show more (?:media|posts|videos)|(?:charger|afficher) (?:plus|davantage)(?: de (?:publications|médias|vidéos))?)$/i.test(clean(n.innerText || n.getAttribute('aria-label'))));
        if (more) more.click();
      }
      const distance=Math.max(200,Math.floor(scroller.clientHeight*.8));
      scroller.scrollBy({top:request.op==='retry-edge'?-distance:distance,behavior:'instant'});
      return {};
    }
    const result=album && profile.site==='x' ? globalThis.videoBraveX.profileAlbum(request.url) :
      profile.site==='x' ? globalThis.videoBraveX.profileMedia(profile.handle,request.options || {},expected.searchParams.get('filter') || section) :
      profile.site==='youtube' ? youtube(section) : tiktok(profile,album?request.url:'');
    if (result.unavailable) return result;
    const gate=document.querySelector('input[autocomplete="username"],[data-e2e="captcha-verify-container"],#captcha_container,ytd-enforcement-message-view-model');
    const words=clean(main?.innerText).slice(0,4800);
    const emptyState=main.querySelector('[data-testid="emptyState"],[data-testid="empty_state"],[role="alert"]');
    const status=clean(emptyState?.innerText || words);
    const hasPosts=Boolean(result.markers?.length);
    if (!result.items.length && !hasPosts) {
      if (gate || /ce compte est privé|this account is private|(?:ces|ses) posts sont protégés|(?:these|these account.s) posts are protected|too many requests|limite de requêtes|sign in to (?:view|see)|log in to (?:view|see)|connectez-vous pour (?:voir|afficher)/i.test(status))
        return {problem:'L’accès à cette rubrique est limité. Ouvre le profil dans Brave et vérifie ta connexion.',
          blocked:Boolean(gate) || /too many requests|limite de requêtes|sign in to|log in to|connectez-vous pour/i.test(status)};
      if (/something went wrong|une erreur s.est produite|ce compte n.existe pas|account doesn.t exist/i.test(status))
        return {problem:'Le site n’a pas chargé cette rubrique. Ouvre le profil dans Brave puis relance la recherche.'};
    }
    const empty=profile.site==='x' && !hasPosts && !result.items.length &&
      /(?:aucun(?:e)? (?:photo|vidéo|diffusion|publication|republication|réponse|média)|pas encore (?:de |(?:publié|posté|republié))|hasn.t (?:posted|reposted)|no (?:media|posts|photos|videos|broadcasts|reposts|replies)|nothing (?:to see|here))/i.test(status);
    const visibleMatch=sel=>[...main.querySelectorAll(sel)].some(n=>!n.closest('[hidden],[aria-hidden="true"]') && n.getClientRects().length);
    const continuation=profile.site==='youtube' && visibleMatch('ytd-continuation-item-renderer,ytm-continuation-item-renderer');
    return {...result,empty,continuation,pending:profile.site==='x' && !hasPosts && !result.items.length && !empty,
      top:scroller.scrollTop,height:scroller.scrollHeight,atEnd:scroller.scrollTop+scroller.clientHeight>=scroller.scrollHeight-5,
      loading:visibleMatch('[role="progressbar"],[aria-busy="true"],ytd-continuation-item-renderer[loading]')};
  }
  chrome.runtime.onMessage.addListener((m,sender,reply)=>{
    if (m.target!=='profile-source' || sender.id!==chrome.runtime.id || !['sample','advance','sample-open','retry-edge'].includes(m.op)) return;
    try {
      const result=sample(m);
      if (result.items?.some(row=>row.titleRank===0)) {
        completeTitles(result.items).then(more=>reply({...result,holdScroll:result.holdScroll || more}),()=>reply(result));
        return true;
      }
      reply(result);
    } catch(error) {reply({problem:error.message});}
  });
})();
