const recorderPage='recorder.html';
let creating;
async function recorderExists() {
  return (await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[chrome.runtime.getURL(recorderPage)]})).length>0;
}
async function ensureRecorder() {
  if (!await recorderExists()) {
    creating ||= chrome.offscreen.createDocument({url:recorderPage,reasons:['USER_MEDIA'],justification:'Enregistrer le direct TikTok choisi dans Brave.'}).finally(()=>creating=null);
    await creating;
  }
}
async function start(m) {
  const tab=await chrome.tabs.get(m.tabId);
  if(!tab.active || !/^https:\/\/(?:www\.|m\.)?tiktok\.com\//.test(tab.url || ''))
    throw Error('Ouvre le direct dans l’onglet TikTok actif.');
  await ensureRecorder();
  const streamId=await chrome.tabCapture.getMediaStreamId({targetTabId:tab.id});
  const key=crypto.randomUUID();
  const r=await chrome.runtime.sendMessage({target:'recorder',type:'begin',key,streamId,tabId:tab.id,title:tab.title || 'TikTok LIVE',url:tab.url.split(/[?#]/)[0]});
  if(!r?.ok) throw Error(r?.error || 'Le démarrage de la capture a échoué.');
  await chrome.scripting.executeScript({target:{tabId:tab.id},args:[key],func:key=>{
    const playing=[...document.querySelectorAll('video')].filter(v=>!v.paused && !v.ended);
    const video=playing.sort((a,b)=>b.clientWidth*b.clientHeight-a.clientWidth*a.clientHeight)[0];
    if(video)video.addEventListener('ended',()=>chrome.runtime.sendMessage({target:'capture-worker',type:'ended',key}).catch(()=>{}),{once:true});
  }}).catch(()=>{});
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(m.target==='capture-worker' && m.type==='ended' && sender.tab) {
    stopOnNavigation(sender.tab.id,m.key);return;
  }
  if(m.target!=='capture-worker' || m.type!=='start' || sender.url!==chrome.runtime.getURL('popup.html')) return;
  start(m).then(()=>reply({ok:true}),e=>reply({error:e.message}));
  return true;
});
async function stopOnNavigation(tabId,key) {
  if(await recorderExists()) await chrome.runtime.sendMessage({target:'recorder',type:'leave',tabId,key}).catch(()=>{});
}
chrome.tabs.onUpdated.addListener((id,change)=>{if(change.status==='loading' || change.url) stopOnNavigation(id);});
chrome.tabs.onRemoved.addListener(id=>stopOnNavigation(id));
