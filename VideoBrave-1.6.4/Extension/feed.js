// Index limité aux identifiants publics des vidéos présentes dans les réponses du fil.
(() => {
  const items=new Map();
  const mediaPaths=new Map();
  const albums=new Map();
  function publishedImages(item) {
    const pictures=item?.imagePost?.images || item?.image_post_info?.images || [];
    return pictures.map((p,i)=>{
      const source=p.imageURL || p.display_image || p.image_url;
      const urls=source?.urlList || source?.url_list || source?.UrlList || [];
      const asset=urls.find(u=>{
        try {const url=new URL(u);return url.protocol==='https:' && !url.port && !url.username && !url.password &&
          /(?:^|\.)(?:tiktokcdn(?:-us|-eu|-row)?\.com|(?:i?byteimg|ibytedtos)\.com|tiktokv\.(?:us|com))$/.test(url.hostname);} catch {return false;}
      });
      return asset ? {slot:i+1,asset} : null;
    }).filter(Boolean);
  }
  function path(raw) {
    try {return new URL(raw).pathname;} catch {return '';}
  }
  function collect(response) {
    const list=response?.itemList || response?.item_list || response?.aweme_list;
    if (!Array.isArray(list)) return;
    for (const item of list) {
      const id=String(item?.id || item?.aweme_id || '');
      if (!/^\d{1,22}$/.test(id)) continue;
      const author=item.author?.uniqueId || item.author?.unique_id || '';
      const title=typeof item.desc==='string' ? item.desc.slice(0,400) : '';
      const photos=publishedImages(item);
      if (photos.length) albums.set(id,{author,title,photos});
      if (!item.video) continue;
      items.set(id,{id,author,title});
      for(const v of [item.video.playAddr,item.video.downloadAddr,item.video.play_addr,...(item.video.bitrateInfo || []).map(b=>b.PlayAddr)]) {
        for(const u of typeof v==='string' ? [v] : v?.UrlList || v?.urlList || v?.url_list || []) {
          const p=path(u);
          if(p.length>30) mediaPaths.set(p,id);
        }
      }
    }
    while(items.size>200) items.delete(items.keys().next().value);
    while(albums.size>200) albums.delete(albums.keys().next().value);
    while(mediaPaths.size>1200) mediaPaths.delete(mediaPaths.keys().next().value);
  }
  function isList(raw) {
    try {
      const u=new URL(raw,location.href);
      return u.origin===location.origin && /^\/api\/(?:recommend|post|related|following|explore|friend|search)\//.test(u.pathname);
    } catch {return false;}
  }
  const original=window.fetch;
  window.fetch=function(...args) {
    const pending=original.apply(this,args);
    if(isList(args[0]?.url || args[0])) pending.then(r=>r.clone().json()).then(collect).catch(()=>{});
    return pending;
  };
  const open=XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open=function(method,raw,...rest) {
    const result=open.call(this,method,raw,...rest);
    if(isList(raw)) this.addEventListener('load',()=> {
      try {collect(this.responseType==='json' ? this.response : JSON.parse(this.responseText));} catch {}
    },{once:true});
    return result;
  };
  window.__videoBraveFindPlaying=(sources,author,description)=>{
    for(const src of sources) {
      const match=items.get(mediaPaths.get(path(src)));
      if(match) return match;
    }
    if(!author || !description) return null;
    const matches=[...items.values()].filter(x=>x.author===author && x.title===description.slice(0,400));
    return matches.length===1 ? matches[0] : null;
  };
  document.addEventListener('videobrave-tiktok-album',event=>{
    const token=event.target;
    if (token?.tagName!=='META') return;
    const id=token.getAttribute('data-post'), handle=token.getAttribute('data-author') || '';
    let data=albums.get(id);
    if (!data && /^\/@[^/]+\/photo\/\d+\/?$/.test(location.pathname)) {
      try {
        const page=JSON.parse(document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__')?.textContent || '{}');
        const item=page.__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct ||
          page.__DEFAULT_SCOPE__?.['webapp.photo-detail']?.itemInfo?.itemStruct;
        if (String(item?.id)===id) data={author:item.author?.uniqueId,title:item.desc,photos:publishedImages(item)};
      } catch {}
    }
    if (data?.author?.toLowerCase()===handle.toLowerCase() && data.photos.length)
      token.setAttribute('data-album',JSON.stringify(data));
  });
})();
