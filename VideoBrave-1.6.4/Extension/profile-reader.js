/* Service worker. Seul l’onglet de consultation créé pour ce catalogue est piloté. */
(() => {
  const prefix='catalogue-reader-';
  const key=id=>prefix+id;
  const get=async id=>(await chrome.storage.session.get(key(id)))[key(id)];
  const page=chrome.runtime.getURL('catalogue.html');
  async function releaseTab(lane,nonce) {
    const record=await get(lane);
    if (!record || (nonce && record.nonce!==nonce)) return;
    await chrome.storage.session.remove(key(lane));
    await chrome.tabs.remove(record.tab).catch(()=>{});
  }
  async function release(owner,nonce) {
    await releaseTab(owner,nonce);
    await releaseTab(owner+'-album',nonce);
    const known=await get(owner+'-known');
    if (known && (!nonce || nonce===known.nonce)) await chrome.storage.session.remove(key(owner+'-known'));
  }
  async function rememberAlbums(owner,nonce,profile,result) {
    const foreign=[...(result?.albums || []),...(result?.previews || [])]
      .filter(url=>VBProfiles.album(profile,url,true) && !VBProfiles.album(profile,url));
    if (!foreign.length) return;
    const lane=owner+'-known', old=await get(lane);
    const urls=new Set(old?.nonce===nonce?old.urls:[]);
    const size=urls.size;
    for (const url of foreign) urls.add(url);
    if (urls.size!==size) await chrome.storage.session.set({[key(lane)]:{nonce,urls:[...urls]}});
  }
  async function command(m,sender) {
    const owner=sender.tab.id, profile=VBProfiles.identify(new URL(sender.url).searchParams.get('profile'));
    if (!['open','sample','advance','retry-edge','release','sample-open','show'].includes(m.op) || !profile || typeof m.nonce!=='string') throw Error('Rouvre le catalogue depuis un profil.');
    if (m.op==='release') {await release(owner,m.nonce);return {};}
    if (m.op==='sample-open') {
      if (profile.site!=='x' || !Number.isInteger(sender.tab.openerTabId)) return {};
      try {
        const answer=await chrome.tabs.sendMessage(sender.tab.openerTabId,{target:'profile-source',op:'sample-open',profile:profile.base,options:m.options}) || {};
        await rememberAlbums(owner,m.nonce,profile,answer);
        return answer;
      } catch {return {};}
    }
    const detail=VBProfiles.album(profile,m.url,true);
    if (detail && !VBProfiles.album(profile,m.url)) {
      const known=await get(owner+'-known');
      if (known?.nonce!==m.nonce || !known.urls.includes(m.url)) throw Error('Cette publication ne figure pas dans le profil lu.');
    }
    if (!detail && !VBProfiles.sections(profile,m.options || {}).some(s=>s.url===m.url))
      throw Error('La page demandée ne correspond pas au profil choisi.');
    const lane=detail?owner+'-album':owner;
    let record=await get(lane);
    if (m.op==='open') {
      if (record && record.nonce!==m.nonce) {await release(owner,record.nonce);record=null;}
      if (record && !await chrome.tabs.get(record.tab).catch(()=>null)) record=null;
      if (!record) {
        const where=Number.isInteger(sender.tab.windowId)?{windowId:sender.tab.windowId}:{};
        const tab=await chrome.tabs.create({url:'about:blank',active:false,openerTabId:owner,...where});
        record={tab:tab.id,nonce:m.nonce};
        try {await chrome.storage.session.set({[key(lane)]:record});}
        catch(error) {await chrome.tabs.remove(tab.id).catch(()=>{});throw error;}
      }
      await chrome.tabs.update(record.tab,{url:m.url,muted:true});
      return {};
    }
    if (!record || record.nonce!==m.nonce) throw Error('L’onglet de consultation est fermé. Relance la recherche.');
    const tab=await chrome.tabs.get(record.tab).catch(()=>null);
    if (!tab) throw Error('L’onglet de consultation a été fermé. Relance la recherche pour le rouvrir.');
    if (m.op==='show') {
      await chrome.tabs.update(record.tab,{active:true});
      return {};
    }
    try {
      const answer=await chrome.tabs.sendMessage(record.tab,{target:'profile-source',op:m.op,url:m.url,profile:profile.base,options:m.options});
      if (tab.status==='loading' && (answer?.problem || answer?.unavailable)) return {loading:true};
      if (!detail && m.op==='sample') await rememberAlbums(owner,m.nonce,profile,answer);
      return answer || {loading:true};
    } catch {return {loading:true};}
  }
  // Les navigations et la fermeture d’un même catalogue sont sérialisées.
  const pending=new Map();
  function serial(id,fn) {
    const result=(pending.get(id) || Promise.resolve()).catch(()=>{}).then(fn);
    pending.set(id,result);
    result.finally(()=>{if(pending.get(id)===result)pending.delete(id);}).catch(()=>{});
    return result;
  }
  chrome.runtime.onMessage.addListener((m,sender,reply)=>{
    if (m.target!=='profile-reader' || !sender.tab || sender.url?.split('?')[0]!==page) return;
    serial(sender.tab.id,()=>command(m,sender)).then(r=>reply({ok:true,...r}),e=>reply({ok:false,error:e.message}));
    return true;
  });
  chrome.tabs.onRemoved.addListener(id=>{if(chrome.storage?.session)serial(id,()=>release(id)).catch(()=>{});});
})();
