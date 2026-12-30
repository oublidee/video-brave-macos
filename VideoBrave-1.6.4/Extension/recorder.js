let session;
const settings=fetch('connexion.json').then(r=>r.json());
async function post(path,body,headers={}) {
  const cfg=await settings;
  const r=await fetch('http://127.0.0.1:'+cfg.port+path,{method:'POST',credentials:'omit',redirect:'error',headers:{Authorization:'Bearer '+cfg.token,...headers},body,signal:AbortSignal.timeout(10000)});
  const data=await r.json();
  if(!r.ok) throw Error(data.error || 'Écriture sur le Mac impossible.');
  return data;
}
const command=(type,params)=>post('/video',JSON.stringify({type,...params}),{'Content-Type':'application/json'});
function stop(s) {
  if(s.recorder && s.recorder.state!=='inactive') s.recorder.stop();
}
async function append(s,blob) {
  for(let n=0;n<blob.size;n+=524288) {
    const part=blob.slice(n,n+524288);
    const headers={'X-Capture':s.id,'X-Offset':String(s.offset),'Content-Type':'application/octet-stream'};
    try {await post('/capture',part,headers);}
    catch {await post('/capture',part,headers);}
    s.offset+=part.size;
  }
}
function release(s) {
  clearInterval(s.timer);
  s.stream?.getTracks().forEach(t=>t.stop());
  s.audio?.close().catch(()=>{});
}
async function finish(s) {
  clearInterval(s.timer);
  release(s);
  try {
    await s.pending;
    await command('capture-end',{id:s.id,error:s.error || s.note || ''});
  } catch { /* Le service récupère les morceaux déjà reçus si Brave disparaît. */ }
  finally {
    if (s.kind === 'youtube-playback' || s.kind?.startsWith('x-')) {
      await chrome.runtime.sendMessage({target:'capture-worker',type:'released',tabId:s.tabId,key:s.key}).catch(()=>{});
    }
    if(session===s) session=null;
  }
}
async function begin(m) {
  if(session) throw Error('Un onglet est déjà en cours d’enregistrement.');
  const s=session={key:m.key,kind:m.kind,url:m.url,tabId:m.tabId,offset:0,pending:Promise.resolve(),queued:0};
  try {
    const source={chromeMediaSource:'tab',chromeMediaSourceId:m.streamId};
    s.stream=await navigator.mediaDevices.getUserMedia({audio:{mandatory:source},video:{mandatory:{...source,maxFrameRate:30,maxWidth:3840,maxHeight:2160}}});
    if(s.left) throw Error('L’onglet a changé avant le début de l’enregistrement.');
    s.audio=new AudioContext();
    s.audio.createMediaStreamSource(s.stream).connect(s.audio.destination);
    s.audio.resume().catch(()=>{});
    const mimeType=['video/webm;codecs=vp8,opus','video/webm;codecs=vp9,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
    if(!mimeType) throw Error('Cet enregistreur WebM est indisponible dans Brave.');
    s.recorder=new MediaRecorder(s.stream,{mimeType,videoBitsPerSecond:7000000,audioBitsPerSecond:128000});
    const result=await command('capture-start',{kind:m.kind,title:m.title,url:m.url,media:m.media,stopAt:m.stopAt,resumeId:m.resumeId,filename:m.filename});
    s.id=result.id;
    if(s.left) throw Error('L’onglet a changé avant le début de l’enregistrement.');
    s.recorder.ondataavailable=({data})=>{
      if(!data.size || s.error) return;
      s.queued+=data.size;
      s.pending=s.pending.then(()=>s.error ? undefined : append(s,data)).catch(e=>{
        s.error=e.message;stop(s);
      }).finally(()=>s.queued-=data.size);
      if(s.queued>64*1024*1024) {
        s.note='Écriture trop lente. La partie reçue a été conservée.';
        stop(s);
      }
    };
    s.recorder.onstop=()=>finish(s);
    s.recorder.onerror=()=>{s.error='Brave a interrompu la capture.';stop(s);};
    s.stream.getVideoTracks()[0].addEventListener('ended',()=>stop(s));
    s.recorder.start(1000);
    let checking=false;
    s.timer=setInterval(async()=>{
      if(checking)return;
      checking=true;
      try {
        const r=await command('capture-control',{id:s.id});
        if (r.stop) {stop(s);return;}
        const state=s.recorder.state;
        if ((s.kind==='youtube-playback' || s.kind==='x-playback') && state!=='inactive' && Boolean(r.pause)!==(state==='paused')) {
          if (r.pause) s.recorder.pause();
          const answer=await chrome.runtime.sendMessage({target:'capture-worker',type:'hold',key:s.key,tabId:s.tabId,paused:Boolean(r.pause)});
          if (!answer?.ok) {s.note='Le lecteur ne répond plus. La partie reçue est conservée.';stop(s);return;}
          if (!r.pause && s.recorder.state==='paused') s.recorder.resume();
        }
      }
      catch {s.note='Connexion au service interrompue. Partie reçue conservée.';stop(s);}
      finally {checking=false;}
    },900);
  } catch(e) {
    release(s);
    if(s.id) await command('capture-end',{id:s.id,error:e.message}).catch(()=>{});
    session=null;
    throw e;
  }
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(m.target!=='recorder') return;
  if(m.type==='status') {reply({active:Boolean(session)});return;}
  if(m.type==='leave') {
    const sameVideo = session?.kind === 'youtube-playback' && m.nextVideo === session.url;
    if(session?.tabId===m.tabId && (!m.key || m.key===session.key) && !sameVideo) {session.left=true;session.note=m.note || '';stop(session);}
    reply({ok:true});return;
  }
  if(m.type==='begin') {
    begin(m).then(()=>reply({ok:true}),e=>reply({error:e.message}));
    return true;
  }
});
