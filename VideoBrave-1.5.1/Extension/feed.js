// Index limité aux identifiants publics des vidéos présentes dans les réponses du fil.
(() => {
  const items=new Map();
  const mediaPaths=new Map();
  function path(raw) {
    try {return new URL(raw).pathname;} catch {return '';}
  }
  function collect(response) {
    const list=response?.itemList || response?.item_list || response?.aweme_list;
    if (!Array.isArray(list)) return;
    for (const item of list) {
      const id=String(item?.id || item?.aweme_id || '');
      if (!/^\d{15,22}$/.test(id) || !item.video) continue;
      const author=item.author?.uniqueId || item.author?.unique_id || '';
      const title=typeof item.desc==='string' ? item.desc.slice(0,400) : '';
      items.set(id,{id,author,title});
      for(const v of [item.video.playAddr,item.video.downloadAddr,item.video.play_addr,...(item.video.bitrateInfo || []).map(b=>b.PlayAddr)]) {
        for(const u of typeof v==='string' ? [v] : v?.UrlList || v?.urlList || v?.url_list || []) {
          const p=path(u);
          if(p.length>30) mediaPaths.set(p,id);
        }
      }
    }
    while(items.size>200) items.delete(items.keys().next().value);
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
})();
