/* Une adresse de profil, indépendante du média actuellement en lecture. */
(() => {
  const xReserved=new Set('home explore search notifications messages settings compose i login logout signup tos privacy premium jobs communities bookmarks intent share about download'.split(' '));
  function identify(raw) {
    try {
      const u=new URL(raw);
      if (u.protocol!=='https:' || u.port || u.username || u.password) return null;
      const path=decodeURIComponent(u.pathname).replace(/\/$/,'');
      if (/^(?:www\.)?(?:x|twitter)\.com$/.test(u.hostname)) {
        const m=/^\/([a-zA-Z0-9_]{1,15})(?:\/(?:media|with_replies|reposts|highlights|articles|likes))?$/.exec(path);
        if (m && !xReserved.has(m[1].toLowerCase())) return {site:'x',service:'X.com',name:'@'+m[1],handle:m[1],base:'https://x.com/'+m[1]};
      }
      if (/^(?:(?:www|m)\.)?tiktok\.com$/.test(u.hostname)) {
        const m=/^\/@([a-zA-Z0-9_.]{1,32})$/.exec(path);
        if (m) return {site:'tiktok',service:'TikTok',name:'@'+m[1],handle:m[1],base:'https://www.tiktok.com/@'+m[1]};
      }
      if (/^(?:(?:www|m)\.)?youtube\.com$/.test(u.hostname)) {
        const m=/^\/(@[\p{L}\p{M}\p{N}_.·-]{1,100}|channel\/UC[A-Za-z0-9_-]{22}|(?:c|user)\/[\p{L}\p{M}\p{N}_.·-]{1,100})(?:\/(?:featured|videos|shorts|streams|live|playlists|posts|community|releases|about|channels|search|podcasts|store|membership))?$/u.exec(path);
        if (m) return {site:'youtube',service:'YouTube',name:m[1].split('/').pop(),base:new URL('/'+m[1],'https://www.youtube.com').href};
      }
    } catch {}
    return null;
  }
  function sections(profile, options) {
    if (profile.site==='youtube') return [['/videos','Vidéos'],['/shorts','Shorts'],['/streams','Directs et rediffusions'],['/posts','Photos des publications']].map(([path,label])=>({url:profile.base+path,label}));
    if (profile.site!=='x') return [{url:profile.base,label:'Publications'}];
    const sections=[['/media','Photos et médias'],['/media?filter=video','Vidéos'],['/media?filter=live','Diffusions'],['','Publications']];
    if (options.replies) sections.push(['/with_replies','Réponses']);
    if (options.reposts) sections.push(['/reposts','Republications']);
    return sections.map(([path,label])=>({url:profile.base+path,label}));
  }
  function album(profile,raw,allowForeign=false) {
    if (typeof raw!=='string') return false;
    try {
      const u=new URL(raw);
      if (u.username || u.password || u.search || u.hash) return false;
      if (profile.site==='x') {
        const post=/^\/([A-Za-z0-9_]{1,15})\/status\/\d{1,22}$/.exec(u.pathname);
        return Boolean(u.origin==='https://x.com' && post && !xReserved.has(post[1].toLowerCase()) &&
          (allowForeign || post[1].toLowerCase()===profile.handle.toLowerCase()));
      }
      return profile.site==='tiktok' && u.origin==='https://www.tiktok.com' &&
        /^\/@[\w.]+\/photo\/\d{1,22}$/.test(u.pathname) && u.pathname.split('/')[1].toLowerCase()===profile.name.toLowerCase();
    } catch {return false;}
  }
  function safeName(value,fallback,maxChars=48) {
    const text=String(value || fallback).replace(/[/\\:\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().replace(/^\.+|\.+$/g,'').trim();
    // Laisser de la place au suffixe et à l’extension, même avec des emojis.
    const chars=Array.from(text || fallback).slice(0,maxChars);
    const encoder=new TextEncoder();
    while (chars.length && encoder.encode(chars.join('')).length>198) chars.pop();
    return chars.join('').trim();
  }
  const limitKey='channelFileLimit';
  let writingLimit=Promise.resolve();
  function fileLimit(field,unlimited) {
    if (unlimited.checked) return 0;
    const n=field.valueAsNumber;
    return /^\d+$/.test(field.value) && Number.isSafeInteger(n) && n>=1 ? n : null;
  }
  async function savedLimit() {
    const result=await chrome.storage?.local?.get(limitKey), value=result?.[limitKey];
    return value && Number.isSafeInteger(value.files) && value.files>0 ?
      {files:value.files,unlimited:value.unlimited===true}:{files:100,unlimited:false};
  }
  async function storeLimit(field,unlimited) {
    if (unlimited.checked && fileLimit(field,{checked:false})===null) field.value=100;
    if (fileLimit(field,unlimited)===null) return;
    const saved={[limitKey]:{files:field.valueAsNumber,unlimited:unlimited.checked}};
    writingLimit=writingLimit.catch(()=>{}).then(()=>chrome.storage?.local?.set(saved));
    await writingLimit;
  }
  globalThis.VBProfiles={identify,sections,album,safeName,fileLimit,savedLimit,storeLimit};
})();
