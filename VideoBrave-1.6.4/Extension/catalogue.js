'use strict';
const by=id=>document.getElementById(id);
const profile=VBProfiles.identify(new URL(location.href).searchParams.get('profile'));
const collection=new Map(), pageSize=40;
const kinds={video:'Vidéo',short:'Short',photo:'Photo',gif:'GIF animé',live:'En direct',replay:'Rediffusion',scheduled:'Diffusion programmée'};
let pageIndex=0, selected=0, silentCount=0, selectNew=false, running=false, paused=false, ending=false;
let folder='', busy=false, committed=false, submission=null, lastOptions='';
let reader=null, drawDeferred=false;
let limitEdited=false, storageError='', limitReady=false;
const currentLimit=()=>VBProfiles.fileLimit(by('file-limit'),by('unlimited'));
async function loadLimit() {
  try {
    const value=await VBProfiles.savedLimit();
    if (!limitEdited) {
      by('file-limit').value=value.files;by('unlimited').checked=value.unlimited===true;
    }
  } catch {storageError='Brave n’a pas pu lire le réglage mémorisé.';}
  finally {limitReady=true;controls();}
}
async function changeLimit() {
  limitEdited=true;
  controls();
  try {await VBProfiles.storeLimit(by('file-limit'),by('unlimited'));storageError='';}
  catch {storageError='Brave n’a pas pu mémoriser ce réglage.';}
  controls();
}
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const locked=()=>busy || committed || Boolean(submission);
const isSilent=i=>i.kind!=='photo' && i.audio==='no';
const options=()=>({replies:by('replies').checked,reposts:by('reposts').checked});
function choose(row,value) {
  value=Boolean(value && !row.item.protected);
  if (row.checked===value) return;
  const cap=currentLimit();
  if (value && (cap===null || (cap>0 && selected>=cap))) return;
  row.checked=value;
  selected+=value?1:-1;
  if (isSilent(row.item)) silentCount+=value?1:-1;
}
function controls() {
  const size=collection.size, cap=currentLimit();
  const invalid=cap===null, over=cap>0 && selected>cap;
  by('limit-settings').disabled=locked() || !limitReady;
  by('file-limit').disabled=by('unlimited').checked;
  by('file-limit').setAttribute('aria-invalid',String(invalid));
  const note=by('limit-note');
  note.textContent=invalid?'Saisis un nombre entier à partir de 1.':over?
    'Tu as coché '+selected+' fichiers. Décoche-en, ajuste le maximum ou clique sur « Tout sélectionner » pour garder les '+cap+' premiers cochés.':
    cap>0 && selected===cap?'Maximum atteint. Décoche un fichier pour en choisir un autre, ou augmente le maximum.':
    'La recherche continue au-delà du maximum. '+(cap?'« Tout sélectionner » coche jusqu’à '+cap+' fichiers.':'Tu peux sélectionner tous les fichiers disponibles.');
  if (storageError) note.textContent+=' '+storageError;
  note.toggleAttribute('data-warning',invalid || over || Boolean(storageError));
  by('counts').textContent=selected+' sur '+size+' sélectionné'+(selected>1?'s':'');
  by('scan').disabled=running || locked() || !profile;
  by('x-options').disabled=running || locked();
  by('pause-scan').hidden=by('end-scan').hidden=!running;
  by('pause-scan').textContent=paused?'Reprendre la recherche':'Pause';
  by('activity').hidden=!running || paused;
  by('all').disabled=!size || locked() || invalid || !limitReady;
  by('none').disabled=(!selected && !selectNew) || locked();
  by('silent-choice').hidden=!silentCount;
  by('silent').disabled=locked();
  by('save').disabled=running || busy || committed || !selected || invalid || over || !limitReady || (silentCount>0 && !by('silent').checked) || !folder;
  by('save').textContent=committed?'Sélection ajoutée':submission&&!busy?'Réessayer l’envoi':busy?'Ajout en cours…':
    selected>1?'Télécharger les '+selected+' médias sélectionnés':selected===1?'Télécharger le média sélectionné':'Télécharger';
  by('pager').hidden=size<=pageSize;
  by('prev').disabled=pageIndex===0;
  by('next').disabled=(pageIndex+1)*pageSize>=size;
  by('page').textContent='Page '+(pageIndex+1)+' sur '+Math.max(1,Math.ceil(size/pageSize));
}
function durationLabel(seconds) {
  if (!Number.isFinite(seconds) || seconds<1) return '';
  const n=Math.floor(seconds), h=Math.floor(n/3600), m=Math.floor(n/60)%60;
  const text=(h?h+':'+String(m).padStart(2,'0'):String(m))+':'+String(n%60).padStart(2,'0');
  return 'Durée '+text;
}
function draw() {
  drawDeferred=false;
  const fragment=document.createDocumentFragment();
  for (const entry of [...collection.values()].slice(pageIndex*pageSize,(pageIndex+1)*pageSize)) {
    const {item}=entry;
    const row=document.createElement('div'), label=document.createElement('label');
    row.className='media';
    const box=document.createElement('input');box.type='checkbox';box.checked=entry.checked;box.disabled=item.protected || locked();
    box.setAttribute('aria-label','Sélectionner '+entry.name);
    box.onchange=()=>{choose(entry,box.checked);box.checked=entry.checked;controls();};
    const kind=[kinds[item.kind],item.relation,durationLabel(item.duration),item.titleRank===0?'Titre à vérifier':'',item.protected?'Indisponible':'',isSilent(item)?'Sans piste audio':''].filter(Boolean).join(' · ');
    label.append(box,document.createTextNode(kind));
    const input=document.createElement('input');input.type='text';input.value=entry.name;input.maxLength=205;
    input.setAttribute('aria-label','Nom du fichier de '+item.name);input.disabled=item.protected || locked();
    input.oninput=()=>{entry.name=input.value;entry.renamed=true;};
    row.append(label,input);fragment.append(row);
  }
  by('items').replaceChildren(fragment);controls();
}
function add(items) {
  let added=0;
  for (const item of items) {
    if (!item?.key || !item.name) continue;
    const existing=collection.get(item.key);
    if (existing) {
      const old=existing.item, checked=existing.checked;
      const refreshed={...old,...item,asset:item.asset || old.asset,
        audio:item.audio==='unknown' ? old.audio || 'unknown' : item.audio || old.audio};
      if (['live','replay','short','scheduled'].includes(old.kind) && item.kind==='video') refreshed.kind=old.kind;
      if (refreshed.restricted || refreshed.kind==='scheduled') refreshed.protected=true;
      if ((old.titleRank ?? 0)>(item.titleRank ?? 0)) {refreshed.titleRank=old.titleRank;refreshed.name=old.name;}
      refreshed.duration=item.duration ?? old.duration;
      refreshed.relation=item.relation || old.relation;
      if (!existing.renamed && refreshed.name!==existing.name) {existing.name=refreshed.name;added++;}
      if (old.duration!==refreshed.duration || old.titleRank!==refreshed.titleRank || old.relation!==refreshed.relation) added++;
      if (old.protected!==refreshed.protected || old.audio!==refreshed.audio || old.kind!==refreshed.kind) {
        if (checked && refreshed.protected) choose(existing,false);
        else if (checked) silentCount+=Number(isSilent(refreshed))-Number(isSilent(old));
        existing.item=refreshed;
        if (!checked && selectNew && old.protected && !refreshed.protected) choose(existing,true);
        added++;
      } else existing.item=refreshed;
      continue;
    }
    const row={item,name:item.name,checked:false,renamed:false};
    collection.set(item.key,row);choose(row,selectNew);added++;
  }
  if (added && !by('items').contains(document.activeElement)) draw();
  else {drawDeferred ||= Boolean(added);controls();}
}
async function rpc(task,op,url) {
  const r=await chrome.runtime.sendMessage({target:'profile-reader',op,url,profile:profile.base,nonce:task.id,options:task.options});
  if (!r?.ok) throw Error(r?.error || 'Le lecteur du profil est indisponible.');
  return r;
}
function collectPage(task,result) {
  add(result.items || []);
  if (task.albumBlocked) return;
  for (const [urls,queue] of [[result.albums,task.albums],[result.previews,task.previews]]) {
    for (const url of urls || []) {
      if (!VBProfiles.album(profile,url,true)) continue;
      const announced=queue===task.albums && !task.multiple.has(url);
      if (queue===task.albums) task.multiple.add(url);
      if (task.visited.has(url) && !(announced && task.current!==url && !task.confirmed.has(url))) continue;
      if (queue===task.albums) task.previews.delete(url);
      if (!task.albums.has(url)) queue.add(url);
    }
  }
}
async function readAlbum(task,url) {
  await rpc(task,'open',url);
  let observed='',stableSince=Date.now(),started=Date.now();
  const postId=url.split('/').pop();
  const relation=collection.get(postId+'/1')?.item.relation || '';
  while (!ending) {
    if (paused) {await delay(200);started=stableSince=Date.now();continue;}
    const r=await rpc(task,'sample',url);
    if (ending) break;
    if (r.blocked && Date.now()-started>3000) {task.albumBlocked=true;task.warnings.add('Vérification des publications interrompue. '+r.problem);return false;}
    const rows=r.items || [], slots=new Set(rows.map(i=>i.slot));
    if (rows.length) {
      add(relation?rows.map(i=>({...i,relation})):rows);
      const signature=[...slots].sort((a,b)=>a-b).join(',')+'|'+(r.expected || '');
      if (signature!==observed) {observed=signature;stableSince=Date.now();}
      const minimum=Math.max(r.expected || 0,task.multiple.has(url) && profile.site==='x'?2:1);
      const complete=Array.from({length:minimum},(_,i)=>i+1).every(i=>slots.has(i));
      if (complete && !r.loading && (profile.site==='tiktok' || Date.now()-stableSince>=1000)) {
        if (slots.size>=2) task.confirmed.add(url);
        return true;
      }
    }
    if (Date.now()-started>18000 || (r.problem && Date.now()-started>3000)) return false;
    await delay(350);
  }
  return false;
}
async function readAlbums(task) {
  let processed=0;
  const status=by('album-status');
  while (!ending && !task.albumBlocked && (!task.feedDone || task.albums.size || task.previews.size)) {
    const queue=task.albums.size?task.albums:task.previews;
    if (paused || !queue.size) {await delay(200);continue;}
    const url=queue.values().next().value;
    queue.delete(url);task.visited.add(url);task.current=url;
    const update=()=>{status.hidden=false;status.textContent='Publications vérifiées individuellement · '+processed+' · En attente · '+(task.albums.size+task.previews.size);};
    update();
    try {
      if (profile.site!=='tiktok' || !collection.has(url+'#1')) {
        if (!await readAlbum(task,url) && !ending) task.unresolved.add(url);
        else task.unresolved.delete(url);
      }
    } catch {if (!ending) task.unresolved.add(url);}
    task.current=null;
    if (!ending) processed++;
    update();
  }
}
function fromIndex(row,section) {
  if (!/^[\w-]{11}$/.test(row.id)) return null;
  const url='https://www.youtube.com/watch?v='+row.id, state=row.live_status;
  const unavailable=['private','premium_only','subscriber_only','needs_auth'].includes(row.availability) ||
    /^\[(?:deleted|private) video\]$/i.test(row.title || '');
  const kind=state==='is_upcoming'?'scheduled':state==='is_live'?'live':state==='was_live' || state==='post_live' || section==='streams'?'replay':section==='shorts'?'short':'video';
  return {key:url,url,kind,restricted:unavailable,protected:unavailable || kind==='scheduled',duration:row.duration ?? null,
    titleRank:row.title?4:0,name:VBProfiles.safeName(row.title,'Vidéo YouTube '+row.id,120)};
}
async function readIndex(task,sections) {
  if (profile.site!=='youtube') return;
  const status=by('source-status'), ids=new Set();
  status.hidden=false;
  for (const section of sections) {
    const tab=section.url.split('/').pop();
    if (ending || !['videos','shorts','streams'].includes(tab)) continue;
    while (paused && !ending) await delay(200);
    if (ending) break;
    const scan=crypto.randomUUID();
    let cursor=0,retries=0,progressAt=Date.now();
    try {
      while (!ending) {
        let r;
        try {r=await api({type:'index-read',scan,profile:profile.base,section:tab,cursor,paused});}
        catch(error) {
          if (error.definitive || ++retries>2) throw error;
          await delay(650);continue;
        }
        if (ending) break;
        if (!Array.isArray(r.rows) || !Number.isSafeInteger(r.cursor) || r.cursor<cursor) throw Error('Index public indisponible.');
        retries=0;
        const rows=r.rows.map(row=>fromIndex(row,tab)).filter(Boolean);
        for (const row of rows) ids.add(row.key);
        add(rows);
        status.textContent='Index public YouTube · '+section.label+' · '+ids.size+' vidéos distinctes répertoriées.';
        if (paused || r.cursor!==cursor) progressAt=Date.now();
        cursor=r.cursor;
        if (r.done) {
          if (r.warning) task.warnings.add(section.label+' · '+r.warning);
          else task.indexDone.add(tab);
          break;
        }
        if (Date.now()-progressAt>90000) throw Error('YouTube n’a pas envoyé de nouvelle page depuis 90 secondes.');
        await delay(paused?600:rows.length?80:420);
      }
    } catch(error) {task.warnings.add(section.label+' · '+error.message+' Les résultats de Brave restent disponibles.');}
    finally {await api({type:'index-close',scan}).catch(()=>{});}
  }
  if (!ending) status.textContent='Index public YouTube · '+ids.size+' vidéos distinctes répertoriées.';
}
async function scanSection(task,section,preview=false) {
  await rpc(task,'open',section.url);
  reader={task,url:section.url};
  const seen=new Set(), sectionKey=section.url.split('/').pop();
  let stillSince=Date.now(),waitingSince=Date.now(),highWater=-1,attempt=0,hadItems=false;
  const prefix=(preview?'Aperçu · ':'')+section.label;
  by('scan-status').textContent=prefix+' · Chargement…';
  while (!ending) {
    if (paused) {await delay(200);stillSince=waitingSince=Date.now();attempt=0;continue;}
    const r=await rpc(task,'sample',section.url);
    if (ending) break;
    if (r.problem || r.unavailable) {
      if (Date.now()-waitingSince<1800) {await delay(300);continue;}
      return r.problem && !preview?section.label+' · '+r.problem:'';
    }
    if (r.empty) return '';
    if (!Array.isArray(r.items) || r.pending) {
      const elapsed=Date.now()-waitingSince;
      if (preview && elapsed>=3200) return '';
      if (elapsed>=3500) {
        by('show-reader').hidden=false;
        by('scan-status').textContent=prefix+' · En attente du site. Tu peux afficher l’onglet de lecture.';
        if (r.atEnd && !attempt) {await rpc(task,'retry-edge',section.url);attempt++;}
        else if (r.pending && r.height) await rpc(task,'advance',section.url);
      }
      if (elapsed>=26000) return section.label+' · La page n’a pas fini de charger.';
      await delay(400);continue;
    }
    waitingSince=Date.now();
    collectPage(task,r);hadItems ||= Boolean(r.items.length);
    if (preview && (r.items.length || r.markers?.length)) return '';
    const before=seen.size;
    for (const marker of r.markers || []) seen.add(marker);
    for (const item of r.items) seen.add(item.key);
    const position=Math.floor((r.top || 0)/250);
    if (seen.size>before || position>highWater) {
      highWater=Math.max(highWater,position);stillSince=Date.now();attempt=0;
    }
    const idle=Date.now()-stillSince;
    if (preview && idle>=3200) return '';
    if (r.atEnd && idle>=3500 && !preview) {
      by('show-reader').hidden=false;
      by('scan-status').textContent=prefix+' · Vérification de la page suivante… '+collection.size+' médias trouvés.';
    } else by('scan-status').textContent=prefix+' · '+collection.size+' médias dans la liste.';
    // Une liste virtualisée peut recycler ses lignes à hauteur identique. Un aller-retour réactive le chargement.
    const retryAt=[2200,6400,13200];
    if (!preview && !r.holdScroll && r.atEnd && attempt<retryAt.length && idle>=retryAt[attempt]) {
      attempt++;await rpc(task,'retry-edge',section.url);
    } else if (!preview && !r.holdScroll) await rpc(task,'advance',section.url);
    if (r.atEnd && !r.loading && !r.continuation && (idle>=18500 || (task.indexDone.has(sectionKey) && idle>=8200))) {
      return !hadItems && !seen.size && !task.indexDone.has(sectionKey)?section.label+' · Aucun média visible dans cette rubrique.':'';
    }
    if (idle>=30000) return section.label+' · Le site n’a pas fourni la suite des résultats.';
    await delay(450);
  }
  return '';
}
async function startScan() {
  if (running || locked() || !profile) return;
  const opts=options(), marker=JSON.stringify(opts);
  if (lastOptions && marker!==lastOptions) resetSelection();
  lastOptions=marker;
  running=true;paused=ending=false;
  const task={id:crypto.randomUUID(),options:opts,albums:new Set(),previews:new Set(),visited:new Set(),
    feedDone:false,albumBlocked:false,current:null,multiple:new Set(),confirmed:new Set(),unresolved:new Set(),indexDone:new Set(),warnings:new Set()};
  const sections=VBProfiles.sections(profile,opts);
  by('album-status').hidden=by('source-status').hidden=true;
  controls();by('scan-status').textContent='Ouverture du profil…';
  const albums=readAlbums(task), index=readIndex(task,sections);
  try {
    if (profile.site==='x') {
      const opened=await rpc(task,'sample-open',profile.base);
      if (!ending) collectPage(task,opened);
      for (const section of sections) {
        if (ending) break;
        await scanSection(task,section,true);
        if (!ending) await delay(150);
      }
    }
    for (const section of sections) {
      if (ending) break;
      const warning=await scanSection(task,section);if(warning) task.warnings.add(warning);
    }
  } catch(error) {task.warnings.add(error.message);}
  finally {
    task.feedDone=true;
    if (!ending) by('scan-status').textContent='Vérification des dernières publications…';
    try {await Promise.all([albums,index]);} catch(error) {task.warnings.add(error.message);}
    try {await rpc(task,'release',profile.base);} catch(error) {task.warnings.add(error.message);}
    if (task.unresolved.size) task.warnings.add(task.unresolved.size+' publication(s) à vérifier sur le site.');
    running=false;paused=false;reader=null;by('show-reader').hidden=true;
    const label=ending?'Recherche arrêtée.':task.warnings.size?(collection.size?'Recherche terminée avec des limites.':'Recherche incomplète.'):'Fin des pages accessibles.';
    by('scan-status').textContent=label+' '+collection.size+' média'+(collection.size>1?'s':'')+' trouvé'+(collection.size>1?'s':'')+'. '+[...task.warnings].join(' ');
    by('scan').textContent='Rechercher à nouveau';draw();
  }
}
function resetSelection() {
  collection.clear();selected=silentCount=pageIndex=0;selectNew=false;by('silent').checked=false;draw();
}
async function readSettings() {
  try {
    const s=await api({type:'queue-info'});folder=s.folder;
    by('output').textContent=folder?folder+' · '+s.format.toUpperCase()+' · '+(s.quality==='max'?'Meilleure qualité':s.quality+'p')+(s.queuePaused?' · File en pause':''):
      'Choisis un dossier dans le menu Vidéo Brave, puis reviens ici.';
  } catch(error) {folder='';by('output').textContent=error.message;}
  controls();
}
function buildSelection() {
  const limit=currentLimit();
  if (limit===null || (limit && selected>limit)) throw Error('Ajuste le maximum de fichiers ou ta sélection.');
  const rows=[];
  for (const row of collection.values()) {
    if (!row.checked) continue;
    const name=row.name.trim(),i=row.item;
    if (!name || /^[.]/.test(name) || /[/\\:\x00-\x1f\x7f]/.test(name) || new TextEncoder().encode(name).length>205)
      throw Error('Corrige le nom du fichier « '+row.item.name+' ».');
    rows.push(profile.site==='x'?{post:i.post,slot:i.slot,kind:i.kind,name,asset:i.asset || '',audio:i.audio,allowSilent:i.audio==='no' && by('silent').checked}:
      {url:i.url,kind:i.kind,name,asset:i.asset,slot:i.slot});
  }
  return {id:crypto.randomUUID(),rows,limit};
}
async function enqueue() {
  if (busy || running || committed || !selected) return;
  busy=true;
  let confirmed=false;
  try {
    submission ||= buildSelection();
    draw();
    const {id,rows,limit}=submission, parts=Math.ceil(rows.length/80);
    for (let part=0;part<parts;part++) {
      const result=await api({type:'channel-part',batch:id,profile:profile.base,part,parts,limit,items:rows.slice(part*80,(part+1)*80)});
      if (result.committed) {confirmed=true;break;}
    }
    if (!confirmed) await api({type:'channel-commit',batch:id});
    committed=true;
    by('feedback').textContent=rows.length+' média'+(rows.length>1?'s ajoutés':' ajouté')+' à la file. Ouvre le menu Vidéo Brave pour suivre les transferts.';
  } catch(error) {
    if (error.definitive) submission=null;
    by('feedback').textContent=error.message;
  } finally {busy=false;draw();}
}
by('items').addEventListener('focusout',()=>setTimeout(()=>{
  if (drawDeferred && !by('items').contains(document.activeElement)) draw();
},0));
by('show-reader').onclick=async()=>{
  if (!reader) return;
  try {await rpc(reader.task,'show',reader.url);} catch(error) {by('scan-status').textContent=error.message;}
};
by('scan').onclick=startScan;
by('pause-scan').onclick=()=>{paused=!paused;by('scan-status').textContent=paused?'Recherche en pause.':'Reprise de la recherche…';controls();};
by('end-scan').onclick=()=>{ending=true;paused=false;by('scan-status').textContent='Fin de la recherche en cours…';};
for (const id of ['replies','reposts']) by(id).onchange=()=>{resetSelection();by('scan-status').textContent='Lance une recherche avec ces options.';};
for (const id of ['all','none']) by(id).onclick=()=>{
  selectNew=id==='all';
  const cap=currentLimit();
  if (selectNew && cap && selected>cap) {
    let kept=0;
    for (const row of collection.values()) if (row.checked && ++kept>cap) choose(row,false);
  }
  for (const row of collection.values()) choose(row,selectNew);
  draw();
};
by('file-limit').oninput=by('file-limit').onchange=by('unlimited').onchange=changeLimit;
by('silent').onchange=controls;by('save').onclick=enqueue;
by('prev').onclick=()=>{pageIndex--;draw();};by('next').onclick=()=>{pageIndex++;draw();};
by('version').textContent='v'+chrome.runtime.getManifest().version;
by('platform').textContent=profile?.service || 'Profil introuvable';
by('owner').textContent=profile?.name || 'Ouvre le menu Vidéo Brave sur la page du profil.';
by('x-options').hidden=profile?.site!=='x';
window.addEventListener('focus',readSettings);loadLimit();readSettings();controls();
