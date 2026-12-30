/* Installé à la demande dans le monde isolé de l’extension, dans l’onglet sélectionné. */
(() => {
  if (globalThis.videoBraveX?.revision === '1.6.4') return;
  const posts = '[role="article"],[data-testid="tweet"],[data-href*="/status/"]';
  const fallbackBoxes = 'article:not([role]),[data-testid="cellInnerDiv"],li[data-index]';
  const player = '[data-testid="videoPlayer"],[data-testid="videoComponent"]';
  const sideColumn = 'aside,[role="complementary"],[data-testid="sidebarColumn"]';
  const moreText = /^(?:(?:show|view|load) (?:more|additional|hidden|probable).*repl(?:y|ies)|more replies|(?:afficher|voir|charger) .*réponses?)/i;
  const recommendations = /^(?:discover more|more posts|you might like|explore more|posts you may like|découvrez plus|découvrir plus|plus de posts|vous aimerez aussi|publications (?:recommandées|suggérées))/i;
  let cache, pageKey, boundarySeen = false;
  function link(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return null;
    try {
      const u = new URL(raw, location.href);
      if (u.protocol !== 'https:' || !/^(?:www\.)?(?:x|twitter)\.com$/.test(u.hostname) || u.port || u.username || u.password) return null;
      const post = /^\/([a-z0-9_]{1,15}|i\/web)\/status\/(\d{1,22})(?:\/(photo|video)\/(\d+))?\/?$/i.exec(u.pathname);
      if (post) return {post:'https://x.com/'+post[1]+'/status/'+post[2],id:post[2],author:post[1],type:post[3],slot:Number(post[4]) || 0};
      const cast = /^\/i\/broadcasts\/([a-z0-9]{5,32})\/?$/i.exec(u.pathname);
      if (cast) return {post:'https://x.com/i/broadcasts/'+cast[1],id:cast[1],author:'',broadcast:true};
    } catch {}
    return null;
  }
  function assetURL(raw, host) {
    try {
      const u = new URL(raw);
      return u.protocol === 'https:' && u.host === host && !u.username && !u.password ? u.href : '';
    } catch {return '';}
  }
  function photoAsset(image) {
    if (!image) return '';
    const sources=[image.currentSrc,image.getAttribute('src'),image.getAttribute('data-src'),
      ...(image.getAttribute('srcset') || '').split(',').map(s=>s.trim().split(/\s+/)[0])];
    for (const raw of sources) {
      const url=assetURL(raw,'pbs.twimg.com');
      if (url && new URL(url).pathname.startsWith('/media/')) return url;
    }
    return '';
  }
  const normalized = value => String(value || '').replace(/\s+/g,' ').trim();
  function visibleRect(elem) {
    const rect = elem.getBoundingClientRect();
    const st = getComputedStyle(elem);
    return rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth &&
      rect.width > 0 && rect.height > 0 && st.visibility === 'visible' && st.display !== 'none' && st.opacity !== '0' &&
      (!elem.checkVisibility || elem.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) ? rect : null;
  }
  function exposed(elem, controls=elem) {
    const rect=visibleRect(elem);
    if (!rect) return null;
    const left=Math.max(0,rect.left), right=Math.min(innerWidth,rect.right);
    const top=Math.max(0,rect.top), bottom=Math.min(innerHeight,rect.bottom);
    for (const y of [.5,.15,.85]) {
      for (const x of [.5,.2,.8]) {
        const hit=document.elementFromPoint(left+(right-left)*x,top+(bottom-top)*y);
        if (hit && (controls.contains(hit) || (hit.contains(elem) && ownerOf(hit) && ownerOf(hit)===ownerOf(elem)))) return rect;
      }
    }
    return null;
  }
  function ownerOf(elem) {
    return elem?.closest(posts) || elem?.closest(fallbackBoxes);
  }
  function playerOf(elem) {
    const classic=elem.closest('[data-testid="videoComponent"]') || elem.closest('[data-testid="videoPlayer"]');
    if (classic) return classic;
    // Dans le nouveau lecteur, le bouton de lecture est un frère de la balise vidéo.
    const group=elem.closest('[role="group"][data-press-control],[role="group"][aria-label]');
    return group && group.querySelectorAll('video').length===1 ? group : elem;
  }
  function metadata(id) {
    const token=document.createElement('meta');
    token.setAttribute('data-post',id);
    (document.head || document.documentElement).append(token);
    try {
      token.dispatchEvent(new Event('videobrave-x-post-v160',{bubbles:true}));
      return JSON.parse(token.getAttribute('data-media')) || {};
    } catch {return {};} finally {token.remove();}
  }
  function sameImage(a,b) {return Boolean(a && b && a.split('?')[0]===b.split('?')[0]);}
  function postOf(article) {
    const direct=link(article.getAttribute('data-href')) ||
      link(article.querySelector(':scope > a[href*="/status/"]')?.getAttribute('href'));
    if (direct) return direct;
    const stamp=[...article.querySelectorAll('time')].find(t=>ownerOf(t)===article)?.closest('a[href]');
    const dated=link(stamp?.getAttribute('href'));
    if (dated) return dated;
    const links=[...article.querySelectorAll('a[href*="/status/"]')].filter(a=>ownerOf(a)===article)
      .map(a=>link(a.getAttribute('href'))).filter(Boolean);
    return links.length && links.every(p=>p.id===links[0].id) ? links[0] : null;
  }
  function postText(box) {
    const classic=box.querySelector('[data-testid="tweetText"],[id$="-text"]');
    if (classic && ownerOf(classic)===box) return normalized(classic.textContent);
    const text=[...box.querySelectorAll('p[lang],[dir="auto"]')].find(n=>ownerOf(n)===box &&
      !n.closest('a,button,header,[role="button"],[role="group"]') &&
      !n.querySelector('video,button,a[href*="/status/"],[dir="auto"]') && normalized(n.textContent));
    return normalized(text?.textContent);
  }
  function postItems(box, info, threadInfo=info) {
    if (!info) return [];
    const meta=metadata(info.id);
    if (meta.author) info={...info,author:meta.author};
    const elements = [];
    const attachment=[...box.querySelectorAll('[id$="-attachments"]')].find(n=>ownerOf(n)===box);
    const mediaArea=attachment || box;
    const castLinks=[...mediaArea.querySelectorAll('a[href*="/i/broadcasts/"]')].filter(a=>ownerOf(a)===box &&
      !/^(?:@\w+ (?:est actuellement|is (?:currently )?live))/i.test(a.getAttribute('aria-label') || ''));
    const casts=new Map(castLinks.map(a=>link(a.getAttribute('href'))).filter(Boolean).map(c=>[c.id,c]));
    const sharedCast=attachment && casts.size===1 && mediaArea.querySelectorAll('video').length===1 ? [...casts.values()][0] : null;
    for (const elem of mediaArea.querySelectorAll('video,'+player+',[data-testid="tweetPhoto"] img,a[href*="/photo/"] img,img[src*="/media/"],img[srcset*="/media/"],a[href*="/video/"],a[href*="/i/broadcasts/"]')) {
      const owner=ownerOf(elem);
      if (owner && owner !== box) continue;
      if (elem.matches('a[href*="/i/broadcasts/"]') && !castLinks.includes(elem)) continue;
      if (elem.tagName==='IMG') {
        const container=elem.closest('[role="group"],.aspect-video');
        if (link(elem.closest('a[href]')?.getAttribute('href'))?.type==='video' ||
          /^(?:miniature de la vidéo|video thumbnail|video preview)$/i.test(elem.alt || '') || container?.querySelector('video')) continue;
      }
      if (elem.matches('a[href*="/video/"]') && (!link(elem.getAttribute('href'))?.slot || elem.querySelector('video,'+player))) continue;
      if (elem.closest('[data-testid="card.layoutSmall.media"]') && elem.tagName === 'IMG') continue;
      let root = elem;
      if (elem.matches(player) || elem.tagName === 'VIDEO') root = playerOf(elem);
      if (elem.tagName === 'IMG' && (!photoAsset(elem) || elem.closest(player))) continue;
      if (elements.some(other => other === root || other.contains(root))) continue;
      elements.push(root);
    }
    const body = postText(box);
    const rows=elements.flatMap((root,index) => {
      const v = root.matches('video') ? root : root.querySelector('video');
      const picture = root.tagName === 'IMG';
      const broadcast = root.matches('a[href*="/i/broadcasts/"]') ? link(root.getAttribute('href')) : v && sharedCast;
      const mediaLink = link(root.closest('a[href]')?.getAttribute('href') || v?.closest('a[href]')?.getAttribute('href'));
      const source = mediaLink?.slot ? mediaLink : info;
      const sourceMeta = source.id===info.id ? meta : metadata(source.id);
      const badge = normalized([root.getAttribute('aria-label'),broadcast && normalized(root.textContent).slice(0,100),...Array.from(root.querySelectorAll('[aria-label],span'),n=>n.getAttribute('aria-label') || n.textContent)]
        .filter(t=>t && t.length<65).join(' '));
      const castLabels=broadcast ? [badge,...castLinks.filter(a=>link(a.getAttribute('href'))?.id===broadcast.id).map(a=>normalized(a.innerText))].join(' ') : badge;
      const replay = /\b(?:replay|rediffusion|ended|terminé)\b/i.test(castLabels);
      const live = !replay && (v?.duration === Infinity || /\b(?:en direct|live broadcast|live now|live)\b/i.test(castLabels));
      let kind = live ? 'live' : picture ? 'photo' : /\bGIF\b/i.test(badge) ? 'gif' : 'video';
      let slot = broadcast ? 1 : mediaLink?.slot || (!box.matches(posts+','+fallbackBoxes) && info.slot) || index+1;
      const post = broadcast?.post || source.post;
      const thumb = picture ? photoAsset(root) : assetURL(v?.poster || root.querySelector('img')?.src,'pbs.twimg.com');
      const direct = assetURL(v?.currentSrc || v?.src,'video.twimg.com');
      const compatible=m=>picture ? m.kind==='photo' : m.kind!=='photo';
      const match=broadcast ? null : sourceMeta.media?.find(m=>compatible(m) && sameImage(m.thumb,thumb)) ||
        sourceMeta.media?.find(m=>compatible(m) && m.slot===slot);
      if (match && !broadcast && (picture ? match.kind==='photo' : match.kind!=='photo')) {
        slot=match.slot;if (!live) kind=match.kind;
      }
      const audio = kind === 'gif' ? 'no' : v && (v.webkitAudioDecodedByteCount > 0 || v.audioTracks?.length > 0) ? 'yes' : 'unknown';
      const author=sourceMeta.author || source.author;
      const name = normalized('X.com '+(author ? '@'+author+' - ' : '')+
        (body || box.querySelector('time')?.dateTime?.slice(0,10) || info.id)).replace(/[/\\:\x00-\x1f]/g,' ').slice(0,48).trim()+
        (elements.length>1 ? ' - '+slot : '');
      return [{elem:root,video:v,item:{post,slot,key:(broadcast?.id || source.id)+'/'+slot,author,kind,name,
        threadPost:threadInfo.post,inPlayer:Boolean(v),conversation:meta.conversation,thumb:thumb || match?.thumb,asset:match?.asset || (picture ? thumb : /\.mp4(?:\?|$)/i.test(direct) ? direct : ''),audio,muted:Boolean(v?.muted || v?.volume===0),
        protected:Boolean(v?.mediaKeys),duration:Number.isFinite(v?.duration) ? v.duration : match?.duration || null}}];
    });
    for (const m of meta.media || []) {
      if (rows.some(r=>r.item.key===info.id+'/'+m.slot)) continue;
      const name=('X.com @'+info.author+' - '+(body || info.id)).replace(/[/\\:\x00-\x1f]/g,' ').slice(0,48).trim()+' - '+m.slot;
      rows.push({elem:null,video:null,item:{...m,key:info.id+'/'+m.slot,post:info.post,author:info.author,
        conversation:meta.conversation,name,audio:m.kind==='gif'?'no':'unknown'}});
    }
    return rows;
  }
  function read(discussion=false, boxesOnly=false, source=null) {
    const here=link(location.href);
    const overlay=here && [...document.querySelectorAll('[role="dialog"],[aria-modal="true"]')].find(n=>visibleRect(n) && n.querySelector('video,'+player));
    const scope=source || overlay || document.querySelector('[data-testid="primaryColumn"]') || document.querySelector('main,[role="main"]') || document;
    const boundary=discussion && [...scope.querySelectorAll('h2,[role="heading"]')].find(n=>
      !n.closest(sideColumn) && recommendations.test(normalized(n.textContent)));
    const boxes=[...scope.querySelectorAll(posts+','+fallbackBoxes)].filter(box=>{
      if (box.closest(sideColumn) || (discussion && box.querySelector('[data-testid="promotedIndicator"]'))) return false;
      if (boundary && !(box.compareDocumentPosition(boundary) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
      return box.matches(posts) || (!box.closest(posts) && !box.querySelector(posts+',article:not([role])'));
    });
    const byBox=new Map(boxes.map(box=>[box,postOf(box)]));
    if (boxesOnly) return {byBox,scope,boundary};
    const rows=[];
    for (const [box,info] of byBox) {
      if (!info) continue;
      let threadInfo=info;
      for (let outer=box.parentElement?.closest(posts); outer; outer=outer.parentElement?.closest(posts)) {
        if (byBox.get(outer)) threadInfo=byBox.get(outer);
      }
      rows.push(...postItems(box,info,threadInfo));
    }
    if (here && !rows.some(r=>r.video) && (here.broadcast || overlay || scope.querySelector('video'))) {
      rows.push(...postItems(scope,here));
    }
    const byPosition=(a,b)=>Math.max(0,a.rect.top)-Math.max(0,b.rect.top) || Math.max(0,a.rect.left)-Math.max(0,b.rect.left);
    const visible=rows.map(r=>({...r,rect:r.elem && exposed(r.video || r.elem,r.elem)})).filter(r=>r.rect).sort(byPosition);
    const first=visible.find(r=>r.item.kind!=='photo');
    // Un lecteur en attente de son lien ne doit pas faire choisir la publication suivante.
    const unlinked=!discussion && [...scope.querySelectorAll('video')].some(video=>{
      if (video.closest(sideColumn) || rows.some(r=>r.video===video)) return false;
      const rect=exposed(video,playerOf(video));
      return rect && (!first || byPosition({rect},first)<=0);
    });
    const focus=unlinked ? null : first?.item;
    const firstBox=boxes.find(box=>byBox.get(box) && exposed(box));
    const anchor=here || (!unlinked && (link(focus?.threadPost || visible[0]?.item.threadPost) || byBox.get(firstBox)));
    const contentReady=Boolean(here && [...byBox.values()].some(p=>p?.id===here.id));
    return {rows,scope,here,boundary,focus,anchor,unlinked,contentReady};
  }
  function inspect() {
    const {here,focus,anchor,unlinked,contentReady} = read();
    const conv=anchor && metadata(anchor.id).conversation;
    const root=conv && /^\d{1,22}$/.test(conv) && conv!==anchor.id ? 'https://x.com/i/web/status/'+conv : anchor?.post;
    const signedIn=Boolean(document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"],[data-testid="SideNav_NewTweet_Button"]') ||
      (document.querySelector('a[href="/compose/post"]') && document.querySelector('a[href="/notifications"]')));
    const loggedOut=!signedIn && Boolean(document.querySelector('input[autocomplete="username"],[data-testid="loginButton"],a[href^="/login"],a[href^="/i/flow/login"]'));
    return {here:here?.post,detail:Boolean(here?.slot),focus:focus || null,anchor:anchor?.post,root,author:anchor?.author,unlinked,contentReady,loggedOut,signedIn};
  }
  function profileScope() {
    const main=document.querySelector('[data-testid="primaryColumn"]') || document.querySelector('main,[role="main"]') || document;
    const regions=main.querySelectorAll('section,[role="region"],[role="feed"]');
    for (const region of regions) {
      if (region.closest(sideColumn)) continue;
      const labelled=(region.getAttribute('aria-labelledby') || '').split(/\s+/).map(id=>document.getElementById(id)?.textContent || '');
      const label=normalized([region.getAttribute('aria-label'),...labelled].join(' '));
      if ((region.matches('[role="feed"]') || /\b(?:fil|timeline|publications|posts|medias|médias)\b/i.test(label)) &&
        region.querySelector(posts+',a[href*="/status/"],[data-testid="emptyState"]')) return region;
    }
    return main;
  }
  function relation(box,info,route) {
    const meta=metadata(info.id);
    const profileLink=box.querySelector('[data-testid="User-Name"] a[href^="/"]')?.getAttribute('href');
    const owner=meta.author || (!['i','i/web'].includes(info.author) && info.author) || /^\/([a-z0-9_]{1,15})\/?$/i.exec(profileLink || '')?.[1] || '';
    const labels=(box.innerText || '').split('\n').slice(0,8).map(normalized);
    const context=normalized(box.querySelector('[data-testid="socialContext"]')?.textContent);
    return {owner:owner.toLowerCase(),repost:route==='reposts' || meta.repost || /repost|retweeted|republi|reposté/i.test(context) ||
      labels.some(s=>/^(?:.{1,60} (?:reposted|retweeted|a republié|a reposté)|vous avez republié)$/i.test(s)),
      reply:meta.reply || labels.some(s=>/^(?:replying to|en réponse à)(?:\s|$)/i.test(s)) || Boolean(box.querySelector('[data-testid="replyContext"]'))};
  }
  function profileMedia(handle, options={}, route='') {
    const scope=profileScope(), {byBox,boundary}=read(true,true,scope);
    const items=new Map(), markers=new Set(), parents=new Map(), admitted=new Map();
    const albums=new Set(), previews=new Set(), identified=new Set();
    function checkAlbum(container, info, tile=false, label='') {
      if (!info || info.broadcast) return;
      const known=metadata(info.id).media || [];
      for (const media of known) {
        const key=info.id+'/'+media.slot;
        if (!items.has(key) && (media.kind!=='photo' || media.asset)) items.set(key,{...media,key,post:info.post,
          name:'X.com @'+info.author+' - '+info.id+' - '+media.slot,audio:media.kind==='gif'?'no':'unknown',relation:label});
      }
      const multiple=[...container.querySelectorAll('svg[aria-label],[role="img"][aria-label],[data-testid*="ultiple"],[data-testid*="arousel"]')]
        .some(n=>/plusieurs|multiple|carousel|carrousel|album|multi.?media/i.test([n.getAttribute('aria-label'),n.getAttribute('data-testid')].join(' ')) &&
          (tile || !ownerOf(n) || ownerOf(n)===container));
      if (multiple && known.length<2) albums.add(info.post);
      else if (tile && !known.length) previews.add(info.post);
    }
    function permitted(r) {return (r.repost ? options.reposts : r.owner===handle.toLowerCase()) && (!r.reply || options.replies);}
    for (const [box,info] of byBox) {
      if (!info) continue;
      // Des conteneurs de la grille se superposent. Seuls les vrais posts définissent la publication parente.
      let outer=box;
      for (let n=box.parentElement;n && n!==scope;n=n.parentElement) if (byBox.get(n)) outer=n;
      parents.set(box,outer);
      if (outer!==box) continue;
      markers.add(info.id);
      const r=relation(box,info,route);
      if (permitted(r)) admitted.set(box,r.repost?'Republication':r.reply?'Réponse':'');
    }
    for (const [box,outer] of parents) {
      if (!admitted.has(outer)) continue;
      checkAlbum(box,byBox.get(box),false,admitted.get(outer));
      for (const {item} of postItems(box,byBox.get(box),byBox.get(outer))) {
        if (items.get(item.key)?.kind==='live' && item.kind==='video') continue;
        if (item.kind==='photo' && !item.asset) continue;
        items.set(item.key,{...item,relation:admitted.get(outer)});
        identified.add(byBox.get(box).id);
        identified.add(byBox.get(outer).id);
      }
    }
    if (['media','video','live'].includes(route)) {
      // Une tuile peut précéder le montage du lecteur et ne contenir que son lien ou son affiche.
      const tiles=scope.querySelectorAll('a[href*="/status/"],[data-href*="/status/"]');
      for (const tile of tiles) {
        if (tile.closest(sideColumn+',nav,[hidden],[data-testid="promotedIndicator"]') ||
            (boundary && !(tile.compareDocumentPosition(boundary) & Node.DOCUMENT_POSITION_FOLLOWING))) continue;
        const info=link(tile.getAttribute('href') || tile.getAttribute('data-href'));
        if (!info || info.slot>32 || !info.slot && tile.querySelector('a[href*="/photo/"],a[href*="/video/"]')) continue;
        if (!info.slot && route!=='media' && identified.has(info.id)) continue;
        const container=tile.closest('[role="listitem"],li') || tile;
        if (container.querySelector('[data-testid="promotedIndicator"]')) continue;
        let outer=null;
        for (let n=tile;n && n!==scope;n=n.parentElement) if (parents.has(n)) outer=parents.get(n);
        if (outer && !admitted.has(outer)) continue;
        if (!outer && !permitted(relation(tile,info,route))) continue;
        const root=tile;
        const image=root.querySelector('img[src*="/media/"],img[srcset*="/media/"],img[data-src*="/media/"]');
        const src=photoAsset(image);
        const video=root.querySelector('video');
        const poster=root.querySelector('img[src*="_video_thumb/"],img[src*="/tweet_video_thumb/"],img[srcset*="_video_thumb/"]');
        const hasPoster=Boolean(poster && assetURL(poster.currentSrc || poster.src,'pbs.twimg.com'));
        const photo=info.type!=='video' && !video && !hasPoster && src && (info.type==='photo' || route==='media');
        if (!photo && info.type!=='video' && !video && !hasPoster) continue;
        if (photo || info.type==='video' || hasPoster) checkAlbum(container,info,true,admitted.get(outer) || '');
        const slot=info.slot || 1, key=info.id+'/'+slot, prev=items.get(key);
        markers.add(info.id);
        const kind=photo?'photo':prev?.kind || 'video';
        const alt=normalized(image?.alt);
        const description=alt && !/^(?:image|photo|média|media)$/i.test(alt)?alt:'';
        const fallback='X.com @'+handle+' - '+(photo?'Photo':'Vidéo')+' '+info.id+' - '+slot;
        const name=VBProfiles.safeName(description?'X.com @'+handle+' - '+description:'',fallback,100);
        const direct=assetURL(video?.currentSrc || video?.src,'video.twimg.com');
        const asset=photo?src:/\.mp4(?:\?|$)/i.test(direct)?direct:'';
        if (!prev) items.set(key,{key,post:info.post,slot,kind,asset,name,thumb:src || '',audio:kind==='gif'?'no':'unknown',relation:admitted.get(outer) || ''});
        else if (description && (!prev.asset || prev.name.includes(info.id))) items.set(key,{...prev,name,asset:prev.asset || asset});
      }
    }
    return {items:[...items.values()],markers:[...markers],albums:[...albums],previews:[...previews].filter(url=>!albums.has(url))};
  }
  function profileAlbum(url) {
    const target=link(url), scope=document.querySelector('[data-testid="primaryColumn"],main,[role="main"]') || document, items=new Map();
    if (!target || target.broadcast) return {items:[],markers:[]};
    let expected=0;
    for (const box of scope.querySelectorAll(posts+','+fallbackBoxes)) {
      const info=postOf(box);
      if (info?.id!==target.id || box.closest(sideColumn)) continue;
      for (const {item} of postItems(box,target)) {
        if (item.key.startsWith(target.id+'/') && (item.kind!=='photo' || item.asset)) items.set(item.key,item);
      }
    }
    // Dans certaines versions du site les photos sont des liens frères, sans article englobant.
    for (const anchor of scope.querySelectorAll('a[href*="/photo/"],a[href*="/video/"]')) {
      const info=link(anchor.getAttribute('href'));
      if (info?.id!==target.id || info.slot<1 || info.slot>32 || anchor.closest(sideColumn)) continue;
      expected=Math.max(expected,info.slot);
      const key=target.id+'/'+info.slot;
      if (items.has(key)) continue;
      const image=anchor.querySelector('img');
      const asset=photoAsset(image);
      if (info.type==='photo' && (!asset || !new URL(asset).pathname.startsWith('/media/'))) continue;
      const name=VBProfiles.safeName(image?.alt,'X.com @'+target.author+' - '+target.id,90)+' - '+info.slot;
      items.set(key,{key,post:target.post,slot:info.slot,kind:info.type==='photo'?'photo':'video',
        asset:info.type==='photo'?asset:'',name,audio:'unknown'});
    }
    const meta=metadata(target.id);
    for (const item of meta.media || []) {
      expected=Math.max(expected,item.slot);
      const key=target.id+'/'+item.slot;
      if (!items.has(key) && (item.kind!=='photo' || item.asset)) items.set(key,{...item,key,post:target.post,
        name:'X.com @'+target.author+' - '+target.id+' - '+item.slot,audio:item.kind==='gif'?'no':'unknown'});
    }
    return {items:[...items.values()],markers:items.size?[target.id]:[],expected};
  }
  async function collect(rounds=0) {
    const here = link(location.href);
    if (!here || here.broadcast) throw Error('Ouvre une publication X.com pour parcourir sa discussion.');
    if (here.post !== pageKey) {cache=new Map(); pageKey=here.post; boundarySeen=false;}
    if (rounds<0) {
      rounds=-rounds;window.scrollTo(0,0);
      await new Promise(resolve=>setTimeout(resolve,300));
    }
    let expanded=false, idle=0;
    for (let i=0;i<=rounds;i++) {
      if (link(location.href)?.post !== here.post) throw Error('La discussion a changé. Rouvre son panneau.');
      const {scope,rows,boundary}=read(true);
      const root=metadata(here.id);
      if (root.author) here.author=root.author;
      else if (here.author==='i/web' || here.author==='i') here.author=rows.find(r=>link(r.item.post)?.id===here.id)?.item.author || here.author;
      for (const entry of rows) {
        if (root.conversation && entry.item.conversation && root.conversation!==entry.item.conversation) continue;
        cache.set(entry.item.key,entry.item);
      }
      const more = [...scope.querySelectorAll('button,[role="button"],a')].find(n => moreText.test(normalized(n.innerText)) &&
        (!boundary || Boolean(n.compareDocumentPosition(boundary) & Node.DOCUMENT_POSITION_FOLLOWING)));
      if (boundary && visibleRect(boundary) && !more) boundarySeen=true;
      if (i===rounds || (boundarySeen && !more)) break;
      const before=scrollY, height=document.documentElement.scrollHeight;
      if (more && visibleRect(more)) {more.click(); expanded=true;}
      else window.scrollBy(0, Math.max(240,Math.floor(innerHeight*.76)));
      await new Promise(resolve=>setTimeout(resolve,450));
      idle=before===scrollY && height===document.documentElement.scrollHeight && !more ? idle+1 : 0;
      if (idle>=3) break;
    }
    return {items:[...cache.values()],author:here.author,post:here.post,boundary:boundarySeen,expanded};
  }
  function arm(target,key,allowSilent) {
    const row=read().rows.find(r=>r.item.key===target && r.video && exposed(r.video,r.elem));
    if (!row) return 'La vidéo choisie doit être visible et en lecture dans cet onglet X.com.';
    const video=row.video;
    if (video.mediaKeys) return 'Ce lecteur utilise un contenu protégé.';
    if (video.paused || video.ended || video.readyState<2 || !video.videoWidth) return 'Lance la vidéo dans X.com, puis rouvre le panneau.';
    const otherAudio=[...document.querySelectorAll('video,audio')].some(other=>other!==video && !other.paused && !other.ended && !other.muted && other.volume>0 && other.readyState>=2);
    if (otherAudio) return 'Un autre lecteur joue du son dans cet onglet. Mets-le en pause et réessaie.';
    if ((video.muted || video.volume===0) && !allowSilent) return 'Active le son dans le lecteur X.com, puis réessaie.';
    const listeners = new AbortController();
    const opts={signal:listeners.signal};
    let previous=video.currentTime, lastMove=Date.now();
    function clear() {clearInterval(timer); listeners.abort(); chrome.runtime.onMessage.removeListener(cleanup);}
    function end(note='') {clear(); chrome.runtime.sendMessage({target:'capture-worker',type:'ended',key,note}).catch(()=>{});}
    let held=false, suspended=false;
    function cleanup(m,sender,reply) {
      if (m.target!=='playback-guard' || m.key!==key) return;
      if (m.type!=='hold') {clear();return;}
      suspended=m.paused;lastMove=Date.now();
      if (suspended) {held=!video.paused;video.pause();reply({ok:true});return;}
      if (!held) {reply({ok:true});return;}
      held=false;
      video.play().then(()=>reply({ok:true}),()=>reply({ok:false}));
      return true;
    }
    const timer=setInterval(()=>{
      if (!video.isConnected || !exposed(video,row.elem) || video.mediaKeys || !read().rows.some(r=>r.video===video && r.item.key===target)) {
        end('La publication a changé ou a quitté l’écran. Partie reçue conservée.');return;
      }
      if (suspended) return;
      if (video.currentTime!==previous) {lastMove=Date.now();previous=video.currentTime;}
      else if (Date.now()-lastMove>25000) end('Lecture interrompue pendant 25 secondes. Partie reçue conservée.');
    },1000);
    video.addEventListener('ended',()=>end(),opts);
    video.addEventListener('volumechange',()=>{
      if (!allowSilent && (video.muted || video.volume===0)) end('Le lecteur a été mis en sourdine. Partie reçue conservée.');
    },opts);
    if (video.loop) {
      let position=video.currentTime;
      video.addEventListener('timeupdate',()=>{if (position>video.duration-.8 && video.currentTime<position-.2) end();position=video.currentTime;},opts);
    }
    for (const event of ['error','encrypted','waitingforkey']) video.addEventListener(event,()=>end('Lecture interrompue. Partie reçue conservée.'),opts);
    window.addEventListener('offline',()=>end('Connexion X.com interrompue. Partie reçue conservée.'),opts);
    window.addEventListener('pagehide',()=>end('Onglet quitté. Partie reçue conservée.'),opts);
    chrome.runtime.onMessage.addListener(cleanup);
    return '';
  }
  globalThis.videoBraveX={revision:'1.6.4',inspect,collect,arm,profileMedia,profileAlbum,profileScope,lookup:key=>({item:read().rows.find(r=>r.item.key===key)?.item || null})};
})();

