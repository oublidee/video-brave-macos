/* Métadonnées de médias que X.com a déjà livrées à cet onglet. Aucune requête supplémentaire. */
(() => {
  const posts=new Map();
  function safe(raw,host) {
    try {const u=new URL(raw);return u.protocol==='https:' && u.host===host && !u.username && !u.password ? u.href : '';}
    catch {return '';}
  }
  function keep(tweet,id,owner) {
    if (!/^\d{1,22}$/.test(id || '')) return;
    const source=tweet.extended_entities?.media || tweet.entities?.media;
    const conversation=String(tweet.conversation_id_str || '');
    if (!conversation && !Array.isArray(source)) return;
    const media=(source || []).slice(0,32).map((m,index)=>{
      const thumb=safe(m.media_url_https,'pbs.twimg.com');
      const variants=(m.video_info?.variants || []).filter(v=>v.content_type==='video/mp4' && safe(v.url,'video.twimg.com'))
        .sort((a,b)=>(b.bitrate || 0)-(a.bitrate || 0));
      const kind=({photo:'photo',video:'video',animated_gif:'gif'})[m.type];
      if (!kind || !thumb) return null;
      return {slot:index+1,kind,thumb,asset:kind==='photo' ? thumb : variants[0]?.url || '',
        duration:m.video_info?.duration_millis/1000 || null};
    }).filter(Boolean);
    const previous=posts.get(id);
    // Une carte compacte peut revenir après le post complet et ne décrire que sa première pièce.
    const old=previous?.media || [];
    const complete=media.length>=old.length?media:old;
    const other=complete===media?old:media;
    const merged=complete.map(item=>{
      const same=other.find(m=>m.kind===item.kind && m.thumb.split('?')[0]===item.thumb.split('?')[0]);
      return same?{...item,asset:item.asset || same.asset,duration:item.duration || same.duration}:item;
    });
    posts.set(id,{conversation:conversation || previous?.conversation || '',author:owner || previous?.author || '',
      reply:Boolean(tweet.in_reply_to_status_id_str || (conversation && conversation!==id) || previous?.reply),
      repost:Boolean(tweet.retweeted_status_result || tweet.retweeted_status_id_str || previous?.repost),
      media:merged});
    if (posts.size>500) posts.delete(posts.keys().next().value);
  }
  function collect(body) {
    const stack=[body];
    while(stack.length) {
      const o=stack.pop();
      if (!o || typeof o!=='object') continue;
      if (o.legacy && (o.__typename==='Tweet' || o.legacy.extended_entities || o.legacy.conversation_id_str)) {
        const owner=o.core?.user_results?.result;
        keep(o.legacy,o.rest_id || o.legacy.id_str,owner?.core?.screen_name || owner?.legacy?.screen_name);
      } else if (o.id_str && o.extended_entities) keep(o,o.id_str,o.user?.screen_name);
      for(const value of Object.values(o)) if(value && typeof value==='object') stack.push(value);
    }
  }
  function timeline(raw) {
    try {const u=new URL(raw,location.href);return u.protocol==='https:' && [location.host,'api.x.com','api.twitter.com'].includes(u.host) && /^(?:\/i\/api)?\/graphql\/[^/]+\/(?:TweetDetail|TweetResultByRestId|TweetResultsByRestIds|HomeTimeline|HomeLatestTimeline|UserTweets(?:AndReplies)?|UserMedia|SearchTimeline|Bookmarks|ListLatestTweetsTimeline|CommunityTweetsTimeline|LikedTweets)(?:\/|$)/.test(u.pathname);}
    catch {return false;}
  }
  const original=window.fetch;
  window.fetch=function(...args) {
    const result=original.apply(this,args);
    if(timeline(args[0]?.url || args[0])) result.then(r=>r.clone().json()).then(collect).catch(()=>{});
    return result;
  };
  const open=XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open=function(method,url,...rest) {
    const r=open.call(this,method,url,...rest);
    if(timeline(url)) this.addEventListener('load',()=>{
      try {collect(this.responseType==='json' ? this.response : JSON.parse(this.responseText));} catch {}
    },{once:true});
    return r;
  };
  document.addEventListener('videobrave-x-post-v160',e=>{
    const token=e.target;
    if (!(token instanceof Element) || token.tagName!=='META') return;
    const value=posts.get(token.getAttribute('data-post'));
    if (value) token.setAttribute('data-media',JSON.stringify(value));
  });
})();

