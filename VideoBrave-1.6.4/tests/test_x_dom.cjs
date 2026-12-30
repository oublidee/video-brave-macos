/* Tests de l’interface dans un profil de navigateur temporaire, avec une page X.com de synthèse. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {pathToFileURL}=require('node:url');
const ext=path.join(__dirname,'..','Extension');
const source=name=>fs.readFileSync(path.join(ext,name),'utf8');
const browser=process.env.VIDEOBRAVE_TEST_BROWSER || [
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/chromium','/usr/bin/google-chrome'
].find(p=>fs.existsSync(p));
function script(js) {return '<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>';}
let host, active, previousResponse;
const route='/'+require('node:crypto').randomUUID();
async function inOpenBrowser(html) {
  if (!host) {
    host=require('node:http').createServer(async(req,res)=>{
      res.setHeader('Cache-Control','no-store');
      if(req.method==='GET' && req.url===route) {
        res.setHeader('Content-Type','text/html; charset=utf-8');
        return res.end(active?.html || '<meta http-equiv="refresh" content="1"><p>Vérification en cours…</p>');
      }
      if(req.method==='POST' && req.url===route+'/result' && active) {
        let msg='';for await(const chunk of req) if(msg.length<500)msg+=chunk;
        const task=active;active=null;previousResponse=res;task.resolve(msg);return;
      }
      res.writeHead(404);res.end();
    });
    await new Promise(resolve=>host.listen(0,'127.0.0.1',resolve));
    console.log('Ouvrir cette page locale dans Brave : http://127.0.0.1:'+host.address().port+route);
  }
  const done=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('Le navigateur de test n’a pas répondu.')),180000);
    active={html,resolve:msg=>{clearTimeout(timer);resolve(msg);}};
    if (previousResponse) {previousResponse.end('suite');previousResponse=null;}
  });
  assert.equal(done,'SUCCÈS');
}
test.after(()=>{previousResponse?.end('fin');host?.close();});
async function inBrowser(body, setup, tests) {
  assert.ok(browser,'Installe Brave ou définis VIDEOBRAVE_TEST_BROWSER.');
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'videobrave-dom-'));
  try {
    const file=path.join(root,'controle.html');
    const js='(async()=>{const check=(v,m)=>{if(!v)throw Error(m)};'+
      'const until=async f=>{const end=Date.now()+10000;while(Date.now()<end){if(f())return;await new Promise(r=>setTimeout(r,25));}throw Error("Délai : "+f)};'+
      'try{'+tests+';document.getElementById("fixture-result").textContent="SUCCÈS"}catch(e){document.getElementById("fixture-result").textContent="ÉCHEC "+e.message}})()';
    const html='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; connect-src \'self\'">'+
      '<style>'+(body.includes('source-heading') ? source('style.css') : '')+'body{margin:0}article{width:360px}video{width:110px;height:60px}</style>'+body+'<output id="fixture-result"></output>'+script('const transportQA=window.fetch.bind(window);')+setup+script(js);
    if(process.env.VIDEOBRAVE_TEST_INTERACTIVE==='1') {
      const notify="const out=document.getElementById('fixture-result');let sent=false;async function notify(){if(sent || !out.textContent)return;sent=true;const r=await transportQA("+JSON.stringify(route+'/result')+",{method:'POST',body:out.textContent});if(await r.text()==='suite')location.reload();}new MutationObserver(notify).observe(out,{childList:true,subtree:true});notify();";
      await inOpenBrowser(html+script(notify));return;
    }
    fs.writeFileSync(file,html);
    const r=spawnSync(browser,['--headless','--disable-gpu','--disable-extensions','--disable-background-networking',
      '--disable-component-update','--no-first-run','--no-default-browser-check','--disable-sync',
      '--user-data-dir='+path.join(root,'profil'),'--window-size=850,900','--virtual-time-budget=12000','--dump-dom',
      pathToFileURL(file).href],{encoding:'utf8',timeout:45000,maxBuffer:3*1024*1024});
    if (r.error) throw r.error;
    const result=r.stdout.match(/<output id="fixture-result">([^<]*)<\/output>/)?.[1];
    assert.equal(result,'SUCCÈS',result || 'Navigateur '+r.status+' / '+r.signal+' · '+r.stderr.slice(-750)+' · '+r.stdout.slice(-300));
  } finally {fs.rmSync(root,{recursive:true,force:true,maxRetries:4,retryDelay:100});}
}
function tweet(owner,id,body,top) {
  return '<article data-testid="tweet" style="position:absolute;top:'+top+'px"><a href="https://x.com/'+owner+'/status/'+id+
    '"><time>12 h</time></a><p data-testid="tweetText">Essai '+id+'</p>'+body+'</article>';
}
const photo='<div data-testid="tweetPhoto"><img width="30" height="20" src="https://pbs.twimg.com/media/photo?format=png"></div>';
const video='<div data-testid="videoPlayer"><video poster="https://pbs.twimg.com/ext_tw_video_thumb/101/image.jpg"></video></div>';
const pageURL='https://x.com/atelier/status/101';
const bindPage=(js,url=pageURL)=>'(function(location){'+js+'})(new URL('+JSON.stringify(url)+'));';
const scenario=fn=>'await ('+fn.toString()+')(check,until);';
const homeURL='https://x.com/home';
const homePlayer='<div role="group" aria-label="Vidéo" data-press-control style="position:relative;width:140px;height:80px">'+
  '<video style="width:100%;height:100%" poster="https://pbs.twimg.com/ext_tw_video_thumb/121/image.jpg"></video>'+
  '<button aria-label="Lire la vidéo" style="position:absolute;inset:0;opacity:.1"></button></div>';
function homePost(id,body,media=homePlayer) {
  const href='/atelier/status/'+id;
  return '<div role="article" data-href="'+href+'"><a href="'+href+'"></a>'+
    '<article role="none"><div dir="auto">'+body+'</div>'+media+'</article></div>';
}
test('accueil X.com moderne : premier lecteur sous ses commandes, permalien, compte et discussion',()=>{
  const html='<nav><a href="/compose/post">Post</a><a href="/notifications">Notifications</a></nav>'+
    '<main><ul style="padding:0;list-style:none"><li style="position:absolute;top:calc(100vh + 50px)">'+homePost('242','Hors écran')+'</li>'+
    '<li data-index="2" style="position:absolute;top:208px">'+homePost('363','Seconde vidéo')+'</li>'+
    '<li data-index="1" id="premier" style="position:absolute;top:32px"><div data-testid="placementTracking">'+homePost('121','Premier paysage')+'</div></li></ul>'+
    '<aside style="position:fixed;right:0;top:0">'+homePost('484','Colonne latérale')+'</aside></main>';
  const setup=script('const fixtureRoute=new URL('+JSON.stringify(homeURL)+');')+
    script('(function(location){'+source('x-page.js')+'})(fixtureRoute);');
  return inBrowser(html,setup,scenario(async check=>{
    const firstBox=document.querySelector('#premier [role="article"]');
    const v=firstBox.querySelector('video');
    const r=v.getBoundingClientRect();
    check(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===firstBox.querySelector('button'),'le calque recouvre la vidéo');
    const inspect=()=>videoBraveX.inspect();
    let page=inspect();
    check(page.focus?.key==='121/1','vidéo visible ignorée sur /home');
    check(page.anchor==='https://x.com/atelier/status/121' && page.root===page.anchor,'discussion de la première vidéo');
    check(page.focus.name.includes('Premier paysage') && page.focus.author==='atelier','nom propre au post');
    check(page.signedIn && !page.loggedOut,'session affichée par X.com');
    firstBox.removeAttribute('data-href');firstBox.querySelector(':scope > a').removeAttribute('href');
    page=inspect();check(!page.focus && page.unlinked && !page.anchor,'ne pas basculer vers le lecteur suivant');
    // Un lien différé suffit à identifier le post, même sans horodatage.
    firstBox.querySelector(':scope > a').setAttribute('href','/atelier/status/121');
    check(inspect().focus?.key==='121/1','permalien rendu en retard');
    const mask=document.createElement('div');Object.assign(mask.style,{position:'fixed',inset:'0',zIndex:9,background:'#000'});
    document.body.append(mask);check(!inspect().focus,'dialogue opaque au-dessus du fil');mask.remove();
    const quoted=document.createElement('a');quoted.href='/source/status/575/video/2';
    const group=v.closest('[role="group"]');group.replaceWith(quoted);quoted.append(group);
    page=inspect();check(page.focus?.key==='575/2' && page.anchor.endsWith('/121'),'média partagé et discussion de la publication visible');
    quoted.replaceWith(group);
    const globalBox=firstBox.parentElement;
    firstBox.replaceWith(...firstBox.childNodes);
    check(inspect().focus?.key==='121/1' && globalBox.closest('li'),'cellule sans article sémantique');
    document.querySelector('#premier').style.display='none';
    check(inspect().focus?.key==='363/1','lecteur suivant après disparition du premier');
    fixtureRoute.pathname='/atelier/status/363';
    const main=document.querySelector('main');
    main.insertAdjacentHTML('beforeend','<div role="article" data-href="/source/status/454"><article role="none"><img src="https://pbs.twimg.com/media/exemple.jpg" width="50" height="48"></article></div>');
    main.insertAdjacentHTML('beforeend','<h2>Discover more</h2><div role="article" data-href="/source/status/565"><video></video></div>');
    const thread=await videoBraveX.collect(0);
    check(thread.items.some(i=>i.key==='454/1' && i.kind==='photo' && i.asset.endsWith('/media/exemple.jpg')),'photo de réponse sans ancien marqueur');
    check(!thread.items.some(i=>/^(484|565)\//.test(i.key)),'colonne latérale et suggestions exclues');
  }));
});
test('page X.com dans Brave : ordre visible, pièces mixtes, discussion, nouvelles réponses et garde du lecteur',()=>{
  const html='<main data-testid="primaryColumn">'+tweet('voisin','202',video,450)+tweet('atelier','101',photo+video,35)+
    tweet('horsfil','707',photo,650)+'<button id="more">Afficher plus de réponses</button><h2 style="position:absolute;top:1250px">Discover more</h2>'+
    tweet('suggestion','808',video,1320)+'</main>';
  const items=[
    {type:'photo',media_url_https:'https://pbs.twimg.com/media/photo?format=png'},
    {type:'video',media_url_https:'https://pbs.twimg.com/ext_tw_video_thumb/101/image.jpg',video_info:{variants:[
      {content_type:'video/mp4',bitrate:250,url:'https://video.twimg.com/ext_tw_video/101/low.mp4'},
      {content_type:'video/mp4',bitrate:500,url:'https://video.twimg.com/ext_tw_video/101/high.mp4'}]}},
    {type:'animated_gif',media_url_https:'https://pbs.twimg.com/tweet_video_thumb/abc.jpg',video_info:{variants:[{content_type:'video/mp4',url:'https://video.twimg.com/tweet_video/abc.mp4'}]}}
  ];
  const payload=[['101','101',items.slice(0,1)],['101','101',items],['202','101',[]],['707','707',[]]].map(([id,conv,m])=>({
    __typename:'Tweet',rest_id:id,legacy:{conversation_id_str:conv,extended_entities:{media:m}}}));
  const prep=script('window.fetch=async()=>new Response('+JSON.stringify(JSON.stringify(payload))+');const events=[];'+
    'window.chrome={runtime:{sendMessage:async m=>events.push(m),onMessage:{addListener(){},removeListener(){}}}};')+
    script(bindPage(source('x-visible-data.js')))+script(bindPage(source('x-page.js')));
  const code=[
    "await fetch('/i/api/graphql/demo/TweetDetail');const token=document.createElement('meta');document.head.append(token);token.setAttribute('data-post','101');await until(()=>{token.dispatchEvent(new Event('videobrave-x-post-v160',{bubbles:true}));return token.hasAttribute('data-media')});",
    "const inspect=videoBraveX.inspect();check(inspect.focus.key==='101/2','premier lecteur visible');check(inspect.focus.asset.endsWith('high.mp4'),'variante livrée par X.com '+inspect.focus.asset+' / '+token.getAttribute('data-media'));",
    "let t=await videoBraveX.collect(0);check(t.items.map(i=>i.key).sort().join(',')==='101/1,101/2,101/3,202/1','discussion et pièces jointes '+t.items.map(i=>i.key));",
    "check(t.items.find(i=>i.kind==='gif').audio==='no','animation muette');",
    "document.querySelector('#more').onclick=e=>{e.target.insertAdjacentHTML('beforebegin',"+JSON.stringify(tweet('voisin','303',photo,590))+");e.target.remove();};",
    "t=await videoBraveX.collect(1);check(t.items.some(i=>i.key==='303/1'),'réponses développées');",
    "const v=document.querySelectorAll('video')[1];Object.defineProperties(v,{paused:{value:false},readyState:{value:4},videoWidth:{value:200},ended:{value:false}});",
    "v.muted=true;check(videoBraveX.arm('101/2','test',false).includes('son'),'sourdine distincte');v.muted=false;",
    "check(videoBraveX.arm('101/2','test',false)==='','démarrage');window.dispatchEvent(new Event('offline'));check(events.at(-1)?.note.includes('interrompue'),'coupure communiquée');"
  ].join('\n');
  return inBrowser(html,prep,code);
});
test('panneau X.com dans Brave : nom, version, choix du son, lot, réponses, connexion et durée',()=>{
  const html=source('popup.html').slice(source('popup.html').indexOf('<main>')).split('<script')[0];
  const item={key:'101/1',post:pageURL,slot:1,author:'atelier',kind:'gif',name:'Animation',audio:'no'};
  const reply={...item,key:'202/1',post:'https://x.com/voisin/status/202',author:'voisin',name:'Paysage',kind:'video',audio:'yes'};
  const prep=script('const first='+JSON.stringify(item)+',other='+JSON.stringify(reply)+';'+
    "const messages=[],moves=[],saved={};let data={format:'mp4',quality:'max',folder:'/dossier-test',jobs:[],version:'1.6.4'};"+
    "const tab={id:7,url:first.post};window.close=()=>{};window.chrome={tabs:{query:async()=>[tab],get:async()=>tab,update:async(id,o)=>moves.push(o.url)},storage:{session:{get:async()=>saved,set:async o=>Object.assign(saved,o)}},runtime:{getManifest:()=>({version:'1.6.4'}),sendMessage:async m=>{messages.push(m);return {ok:true}}},scripting:{executeScript:async r=>r.files?[]:[{result:r.args[0]==='inspect'?{here:first.post,anchor:first.post,focus:first,loggedOut:true,contentReady:true}:r.args[0]==='collect'?{post:first.post,author:'atelier',items:[first,other]}:{item:first}}]}};"+
    "window.fetch=async (u,o)=>{if(u==='connexion.json')return new Response(JSON.stringify({port:42,token:'essai'}));const m=JSON.parse(o.body);messages.push(m);let result=data;if(m.type==='x-plan')result={names:m.items.map(i=>({key:i.key,name:i.name+'.mp4'}))};if(m.type==='x-add')result={added:m.items.length};return new Response(JSON.stringify(result))};")+
    ['url.js','profiles.js','tracks.js','x-panel.js','local-api.js','popup.js'].map(x=>script(source(x))).join('');
  const code=[
    "const by=id=>document.getElementById(id);await until(()=>!by('start').disabled);check(by('version').textContent==='v1.6.4','version');check(by('start').textContent==='Télécharger','libellé');check(by('filename').value==='Animation','nom prérempli');",
    "by('filename').value='Mon choix';by('start').click();await until(()=>by('x-confirm').open);check(by('x-confirm-text').textContent.includes('Sans piste audio'),'avertissement');by('x-confirm').close('cancel');await until(()=>!by('start').disabled);check(!messages.some(m=>m.type==='x-add'),'annulation');",
    "by('start').click();await until(()=>by('x-confirm').open);by('x-confirm').close('save');await until(()=>messages.some(m=>m.type==='x-add'));check(messages.find(m=>m.type==='x-add').items[0].name==='Mon choix','nom édité');check(messages.find(m=>m.type==='x-add').items[0].allowSilent,'consentement son');",
    "by('x-thread').click();await until(()=>by('x-items').children.length===2);check(by('x-replies').checked,'réponses par défaut');by('x-replies').click();check(by('x-items').children.length===1,'filtre auteur');by('x-replies').click();by('x-items').querySelector('input[type=checkbox]').click();by('x-sub').value='Album';by('x-save').click();await until(()=>messages.filter(m=>m.type==='x-add').length===2);const group=messages.filter(m=>m.type==='x-add').at(-1);check(group.items.length===1 && group.items[0].name==='Paysage' && group.subfolder==='Album','lot sélectionné');",
    "by('x-limit').value='1';by('x-limit').dispatchEvent(new Event('change'));by('x-select-all').click();check(by('x-count').textContent.startsWith('1 sur 2'),'maximum du fil');by('x-unlimited').click();by('x-select-all').click();check(by('x-count').textContent.startsWith('2 sur 2'),'fil sans limite');",
    "by('x-as-live').click();by('x-stop').value='30';by('start').click();await until(()=>by('x-confirm').open);by('x-confirm').close('save');await until(()=>messages.some(m=>m.kind==='x-live'));const rec=messages.find(m=>m.kind==='x-live');check(rec.tabId===7 && rec.stopAt>Date.now()/1000+1750,'arrêt à 30 min');",
    "check(!by('x-login').hidden,'connexion proposée sur session déconnectée');by('x-login').click();await until(()=>moves.length===1);check(moves[0]==='https://x.com/i/flow/login' && Object.values(saved)[0].returnUrl===first.post,'connexion et reprise dans le même onglet');"
  ].join('\n');
  return inBrowser(html,prep,code);
});

for (const manual of [false,true]) {
  test('accueil et panneau reliés : '+(manual?'actualisation manuelle':'chargement progressif automatique'),()=>{
    const popup=source('popup.html').split('<main>')[1].split('<script')[0];
    const html='<nav><a href="/compose/post">Post</a><a href="/notifications">Notifications</a></nav>'+
      '<main id="timeline" data-testid="primaryColumn" style="position:fixed;right:0;top:0;width:230px;z-index:2"></main><main>'+popup;
    const setup=script('const manualCase='+JSON.stringify(manual)+', demoCard='+JSON.stringify(homePost('121','Premier paysage'))+
      ', nextCard='+JSON.stringify(homePost('242','Autre publication'))+';')+script(bindPage(source('x-page.js'),homeURL))+
      script('('+function fixture(){
        const tab={id:7,url:'https://x.com/home'};
        window.qa={scans:0,requests:[],moves:[],state:{version:'1.6.4',folder:'/dossier-test',format:'mkv',quality:'max',jobs:[]}};
        const saved={'x-navigation-7':{returnUrl:'https://x.com/home'}};
        window.close=()=>{};
        window.chrome={
          tabs:{query:async()=>[tab],get:async()=>tab,update:async(id,o)=>qa.moves.push(o.url)},
          storage:{session:{get:async()=>saved,set:async o=>Object.assign(saved,o)}},
          runtime:{getManifest:()=>({version:'1.6.4'})},
          scripting:{executeScript:async r=>{
            if (r.files) return [];
            const [op,arg]=r.args;
            if (op==='inspect') qa.scans++;
            return [{result:await videoBraveX[op](arg)}];
          }}
        };
        window.fetch=async (u,o)=>{
          if (u==='connexion.json') return Response.json({port:42,token:'essai-local'});
          const m=JSON.parse(o.body);qa.requests.push(m);
          if (m.type==='x-plan') return Response.json({names:m.items.map(i=>({name:i.name+'.mkv'}))});
          if (m.type==='x-add') return Response.json({added:m.items.length});
          return Response.json(qa.state);
        };
      }.toString()+')();')+['url.js','profiles.js','tracks.js','x-panel.js','local-api.js','popup.js'].map(x=>script(source(x))).join('');
    const checks=scenario(async (check,until)=>{
      const by=id=>document.getElementById(id);
      await until(()=>qa.scans>0 && by('folder').textContent==='/dossier-test');
      check(by('start').disabled && by('x-thread').disabled,'aucune tâche possible avant le chargement du fil');
      if (manualCase) {
        await until(()=>!by('x-detect').hidden && !by('x-detect').disabled);
        check(qa.scans===5,'la recherche automatique doit s’arrêter');
        by('filename').value='Nom saisi pendant le chargement';
      }
      by('timeline').innerHTML=demoCard;
      if (manualCase) by('x-detect').click();
      await until(()=>!by('start').disabled && !by('x-thread').disabled);
      check(qa.scans>=2 && by('x-detect').hidden,'reconnaissance après le chargement');
      check(by('x-login').hidden && by('x-return').hidden && by('x-session').hidden,'session reconnue et retour obsolète masqué');
      check(by('filename').value===(manualCase?'Nom saisi pendant le chargement':'X.com @atelier - Premier paysage'),'nom de la sélection');
      check(by('start').textContent==='Télécharger' && by('extension').textContent==='.mkv','bouton et format mémorisé');
      by('filename').value='Mon choix';
      by('timeline').insertAdjacentHTML('afterbegin',nextCard);
      by('start').click();
      await until(()=>qa.requests.some(m=>m.type==='x-add'));
      const [item]=qa.requests.find(m=>m.type==='x-add').items;
      check(item.post==='https://x.com/atelier/status/121' && item.slot===1 && item.name==='Mon choix','télécharger le média verrouillé et le nom édité');
      by('x-thread').click();await until(()=>qa.moves.length===1);
      check(qa.moves[0]===item.post,'ouvrir la discussion du même média');
    });
    return inBrowser(html,setup,checks);
  });
}

function profileSource(profile,url,extra='') {
  const messages=script('let receiver;window.chrome={runtime:{id:"fixture",onMessage:{addListener:fn=>receiver=fn}}};'+
    'function inspectPage(options,where,op,reply){return receiver({target:"profile-source",op,profile:'+JSON.stringify(profile)+',url:where,options},{id:"fixture"},reply);};'+
    'window.sample=(options={},where='+JSON.stringify(url)+',op="sample")=>{let result;inspectPage(options,where,op,r=>result=r);return result;};'+
    'window.sampleAsync=(options={},where='+JSON.stringify(url)+')=>new Promise(resolve=>inspectPage(options,where,"sample",resolve));');
  return messages+script(source('profiles.js'))+extra+script(bindPage(source('profile-source.js'),url));
}
test('profil X.com : publications, réponses, republications, citations et recommandations',()=>{
  const base='https://x.com/atelier';
  const picture=(person,n,body='')=>tweet(person,n,body+photo,40);
  const own=picture('atelier','101'),reply=picture('atelier','102','<div data-testid="replyContext">En réponse à @voisin</div>');
  const repost=picture('voisin','103','<div data-testid="socialContext">Atelier a republié</div>');
  const quote=tweet('atelier','105',picture('source','106'),60);
  const html='<main>'+own+reply+repost+picture('voisin','104')+quote+'<h2>Discover more</h2>'+picture('atelier','107')+'</main>';
  return inBrowser(html,profileSource(base,base,script(bindPage(source('x-page.js'),base))),scenario(async check=>{
    const ids=o=>sample(o).items.map(i=>i.key).sort().join(',');
    check(ids({})==='101/1,106/1','publications et citations '+ids({}));
    check(ids({replies:true})==='101/1,102/1,106/1','réponses seulement');
    check(ids({reposts:true})==='101/1,103/1,106/1','republications seulement');
    check(ids({replies:true,reposts:true})==='101/1,102/1,103/1,106/1','combinaison des filtres');
  }));
});
test('chaîne YouTube : titres, directs et diffusions programmées',()=>{
  const base='https://www.youtube.com/@atelier',url=base+'/streams';
  const card=(id,badge)=>'<ytd-rich-item-renderer><a href="https://www.youtube.com/watch?v='+id+'" id="video-title">Atelier '+id+'</a><span overlay-style="'+badge+'"></span></ytd-rich-item-renderer>';
  const html='<main><ytd-rich-grid-renderer>'+card('aaaaaaaaaaa','LIVE')+card('bbbbbbbbbbb','UPCOMING')+card('ccccccccccc','DEFAULT')+'<aside>'+card('ddddddddddd','LIVE')+'</aside></ytd-rich-grid-renderer></main>';
  return inBrowser(html,profileSource(base,url),scenario(async check=>{
    const r=sample();
    check(r.items?.length===3,'cartes de la chaîne '+JSON.stringify(r));
    check(r.items.map(i=>i.kind).join(',')==='live,scheduled,replay','état des diffusions');
    check(r.items[1].protected && r.items[2].name==='Atelier ccccccccccc','titre et disponibilité');
  }));
});
test('profil TikTok : vidéos de l’auteur, album de deux photos et lien de direct',()=>{
  const base='https://www.tiktok.com/@atelier';
  const html='<main><a href="'+base+'/live">LIVE</a><div data-e2e="user-post-item-list"><a href="'+base+'/video/123">Valeur</a><a href="'+base+'/photo/124">Album</a><a href="https://www.tiktok.com/@voisin/video/125">Autre auteur</a></div></main>';
  const extra=script("window.fetch=async()=>Response.json({itemList:[{id:'124',author:{uniqueId:'atelier'},desc:'Carnet',imagePost:{images:[1,2].map(n=>({imageURL:{urlList:['https://p16.tiktokcdn.com/img/'+n+'.jpg']}}))}}]});")+script(bindPage(source('feed.js'),base));
  return inBrowser(html,profileSource(base,base,extra),scenario(async(check,until)=>{
    await fetch('https://www.tiktok.com/api/post/item_list/');
    await until(()=>sample().items.some(i=>i.slot===2));
    const r=sample();check(r.items.length===4,'deux photos, une vidéo et le direct du compte');
    check(r.items.filter(i=>i.kind==='photo').map(i=>i.name).join(',')==='Carnet - 1,Carnet - 2','noms et positions');
    check(r.items.every(i=>i.url.includes('/@atelier/')),'profil ouvert exclusivement');
  }));
});
test('catalogue dans Brave : sélection paginée, édition, silence, reprise après réponse perdue',()=>{
  const base='https://x.com/atelier';
  const html=source('catalogue.html').split('<body>')[1].split('<script')[0];
  const fixture=script('('+function(){
    window.qa={requests:[],reads:0,parts:[],commits:0,received:false,failOnce:true};
    const media=n=>({key:n+'/1',slot:1,post:'https://x.com/atelier/status/'+n,kind:n===2?'gif':'video',name:'Média '+n,audio:n===2?'no':'yes',protected:n===4});
    window.chrome={runtime:{getManifest:()=>({version:'1.6.4'}),sendMessage:async m=>{
      qa.requests.push(m);
      if(m.op==='sample'){
        qa.reads++;
        const last=qa.reads===1?52:91;
        return {ok:true,items:Array.from({length:last},(_,i)=>media(i+1)),markers:[String(last)],top:0,height:600,atEnd:true};
      }
      return {ok:true};
    }}};
    window.fetch=async(u,o)=>{
      if(u==='connexion.json')return Response.json({port:42,token:'essai'});
      const m=JSON.parse(o.body);
      if(m.type==='queue-info')return Response.json({folder:'/dossier-test',quality:'max',format:'mkv'});
      if(m.type==='channel-part'){
        qa.parts.push(m);
        return Response.json(qa.received?{committed:true,added:89}:{prepared:m.part+1});
      }
      if(m.type==='channel-commit'){
        qa.commits++;qa.received=true;
        if(qa.failOnce){qa.failOnce=false;throw Error('réponse perdue');}
      }
      return Response.json({});
    };
  }.toString()+')();');
  const setup=fixture+script(source('profiles.js'))+script(source('local-api.js'))+script(bindPage(source('catalogue.js'),'chrome-extension://fixture/catalogue.html?profile='+encodeURIComponent(base)));
  return inBrowser(html,setup,scenario(async(check,until)=>{
    const by=id=>document.getElementById(id);
    by('replies').click();by('reposts').click();by('scan').click();
    await until(()=>by('counts').textContent.includes('sur 52'));
    by('pause-scan').click();check(by('pause-scan').textContent.includes('Reprendre'),'pause de recherche');
    by('all').click();check(by('counts').textContent.startsWith('51 sur 52'),'entrée indisponible exclue');
    by('pause-scan').click();
    await until(()=>by('counts').textContent.startsWith('90 sur 91'));
    by('end-scan').click();await until(()=>by('pause-scan').hidden);
    check(qa.requests.some(m=>m.op==='release') && qa.requests[0].options.replies && qa.requests[0].options.reposts,'onglet temporaire libéré et filtres transmis');
    by('none').click();check(by('counts').textContent.startsWith('0 sur 91'),'désélection globale');
    by('all').click();by('next').click();by('next').click();
    check(by('page').textContent==='Page 3 sur 3','pagination');
    by('items').querySelector('[type=checkbox]').click();by('prev').click();by('prev').click();
    const name=by('items').querySelector('[type=text]');name.value='Mon choix';name.dispatchEvent(new Event('input'));
    check(by('save').disabled && !by('silent-choice').hidden,'accord des médias muets');
    by('silent').click();check(by('save').textContent.includes('89'),'total du lot');
    by('save').click();await until(()=>by('save').textContent.includes('Réessayer'));
    check(qa.parts.length===2 && qa.parts[0].items.length===80 && qa.parts[1].items.length===9,'2 parties');
    check(qa.parts[0].items[0].name==='Mon choix' && qa.parts[0].items[1].allowSilent,'nom et consentement conservés');
    by('save').click();await until(()=>by('save').textContent==='Sélection ajoutée');
    check(qa.parts[2].batch===qa.parts[0].batch && qa.commits===1,'reprise sans répéter la validation');
  }));
});
test('menu Brave : les trois profils, le profil changé et les commandes de file',()=>{
  const html=source('popup.html').split('<main>')[1].split('<script')[0];
  const prep=script('('+function(){
    const tab={id:7,url:'https://www.youtube.com/@atelier'};
    const make=id=>({id,batch:'lot',profile:'https://www.youtube.com/@atelier',url:'https://www.youtube.com/watch?v='+String(id).padStart(11,'0'),
      title:'Fichier '+id,folder:'/dossier-test',state:id===1?'active':'queued',format:'mp4'});
    window.qa={tab,opened:[],requests:[],data:{folder:'/dossier-test',quality:'max',format:'mp4',version:'1.6.4',jobs:[make(1),make(2)]}};
    window.chrome={runtime:{getManifest:()=>({version:'1.6.4'}),getURL:n=>'chrome-extension://fixture/'+n},
      tabs:{get:async()=>tab,query:async()=>[tab],create:async opts=>qa.opened.push(opts.url)},storage:{session:{get:async()=>({}),set:async()=>{}}},
      scripting:{executeScript:async o=>o.files?[]:[{result:o.args?.[0]==='inspect'?{here:'',signedIn:true,contentReady:true}:null}]}};
    window.fetch=async(u,o)=>{
      if(u==='connexion.json')return Response.json({port:42,token:'essai'});
      const m=JSON.parse(o.body),data=qa.data;
      if(m.type!=='status')qa.requests.push(m);
      if(m.type==='queue-pause'||m.type==='queue-resume')data.queuePaused=m.type==='queue-pause';
      if(m.type==='skip'||m.type==='resume-item')data.jobs.find(j=>j.id===m.id).state=m.type==='skip'?'skipped':'queued';
      if(m.type==='stop-batch')for(const j of data.jobs)j.state='cancelled';
      return Response.json(data);
    };
  }.toString()+')();')+['url.js','profiles.js','tracks.js','x-panel.js','local-api.js','popup.js'].map(x=>script(source(x))).join('');
  return inBrowser(html,prep,scenario(async(check,until)=>{
    const by=id=>document.getElementById(id);
    const button=(container,label)=>Array.from(container.querySelectorAll('button')).find(b=>b.textContent===label);
    await until(()=>by('folder').textContent==='/dossier-test' && by('channel-hint').textContent.includes('YouTube'));
    by('open-channel').click();await until(()=>qa.opened.length===1);
    check(new URL(qa.opened[0]).searchParams.get('profile')==='https://www.youtube.com/@atelier','chaîne YouTube réellement visée');
    by('queue-toggle').click();await until(()=>by('queue-toggle').textContent==='Reprendre la file');
    check(by('jobs').textContent.includes('En pause'),'transfert marqué en pause');
    button(by('jobs'),'Passer').click();await until(()=>by('show-skipped').textContent.includes('(1)'));
    by('show-skipped').click();await until(()=>by('show-skipped').textContent==='Toute la file');
    button(by('jobs'),'Reprendre').click();await until(()=>by('show-skipped').hidden);
    by('queue-toggle').click();await until(()=>by('queue-toggle').textContent==='Pause');
    button(by('jobs'),'Stopper le lot').click();await until(()=>qa.requests.some(m=>m.type==='stop-batch' && m.batch==='lot'));
    qa.tab.url='https://www.tiktok.com/@studio';await identify();
    by('open-channel').click();await until(()=>qa.opened.length===2);
    check(new URL(qa.opened[1]).searchParams.get('profile')===qa.tab.url,'profil TikTok');
    qa.tab.url='https://x.com/atelier/media';await identify();
    by('open-channel').click();await until(()=>qa.opened.length===3);
    check(new URL(qa.opened[2]).searchParams.get('profile')==='https://x.com/atelier','profil X.com');
    qa.tab.url='https://x.com/autre';by('open-channel').click();
    await until(()=>by('notice').textContent.includes('profil a changé'));
    check(qa.opened.length===3,'évite un compte changé');
    qa.tab.url='https://x.com/home';await identify();
    check(by('open-channel').disabled,'accueil exclu');
  }));
});

test('X.com : grille Photos sans article, plusieurs positions et profil ouvert',()=>{
  const base='https://x.com/atelier',url=base+'/media';
  const tile=(author,id,slot)=>'<div role="listitem"><div role="link" data-href="/'+author+'/status/'+id+'"><a href="/'+author+'/status/'+id+'/photo/'+slot+'"><img alt="Détail du paysage" src="https://pbs.twimg.com/media/exemple'+slot+'?format=jpg"></a></div></div>';
  const html='<main><section role="region" aria-label="Fil"><ul><li><div role="list">'+
    tile('atelier','101',1)+tile('atelier','101',2)+tile('voisin','106',1)+'</div></li></ul></section>'+
    '<aside>'+tile('atelier','555',1)+'</aside></main>';
  return inBrowser(html,profileSource(base,url,script(bindPage(source('x-page.js'),url))),scenario(async check=>{
    const r=sample(),seed=sample({},undefined,'sample-open');
    check(r.items.map(i=>i.key).sort().join(',')==='101/1,101/2','une ligne par photo du profil '+JSON.stringify(r.items));
    check(r.items.every(i=>i.kind==='photo' && i.asset.includes('/media/exemple') && i.name.includes('paysage')),'format et nom proposés');
    check(seed.items.length===2 && !sample({},'https://x.com/atelier/media?filter=video').items,'onglet ouvert et compatibilité du filtre');
  }));
});
test('X.com : vignette du lecteur, direct de l’avatar, lien et lecteur de la même diffusion',()=>{
  const base='https://x.com/atelier',url=base+'/media?filter=video';
  const badge='<a aria-label="@atelier est actuellement dans une diffusion en direct active" href="/i/broadcasts/zzzzzz">EN DIRECT</a>';
  const vid='<div role="group" aria-label="Vidéo"><video></video><img alt="Miniature de la vidéo" src="https://pbs.twimg.com/media/apercu?format=jpg"></div>';
  const html='<main><div role="article" data-href="/atelier/status/101">'+badge+'<div id="a-attachments">'+vid+'</div></div>'+
    '<div role="article" data-href="/atelier/status/102">'+badge+'<div id="b-attachments"><video></video><a href="/i/broadcasts/abc123">REDIFFUSION</a><a href="/i/broadcasts/abc123">Ouvrir la diffusion</a></div></div></main>';
  return inBrowser(html,profileSource(base,url,script(bindPage(source('x-page.js'),url))),scenario(async check=>{
    const rows=sample().items;
    check(rows.length===2 && rows.every(i=>i.kind==='video' && i.slot===1),'deux médias et aucune vignette téléchargée '+JSON.stringify(rows));
    check(rows.some(i=>i.key==='101/1') && rows.some(i=>i.post==='https://x.com/i/broadcasts/abc123'),'la rediffusion appartient bien au post');
  }));
});
test('X.com : republications dédiées et chargement distingué d’un profil vide ou privé',()=>{
  const base='https://x.com/atelier',url=base+'/reposts';
  const html='<main id="fil"></main>';
  return inBrowser(html,profileSource(base,url,script(bindPage(source('x-page.js'),url))),scenario(async check=>{
    const root=document.getElementById('fil');
    check(sample({reposts:true}).pending && !sample({reposts:true}).empty,'page en cours');
    root.innerHTML='<div data-testid="emptyState">Aucune republication pour le moment.</div>';
    check(sample({reposts:true}).empty && !sample({reposts:true}).pending,'rubrique explicitement vide');
    root.firstChild.textContent='Ces posts sont protégés.';
    check(sample({reposts:true}).problem.includes('accès'),'profil protégé');
    root.innerHTML='<div role="article"><div role="article" data-href="/source/status/807"><div id="q-attachments"><video></video></div></div></div>';
    check(sample({reposts:true}).items[0]?.relation==='Republication','republication et conteneur externe vide');
    check(!sample({},undefined,'sample-open').items,'filtrage de l’onglet initial');
    check(!sample({reposts:true},'https://x.com/voisin/reposts','sample-open').problem,'lecture autorisée centrée sur l’onglet');
  }));
});
test('YouTube : le titre sémantique prime sur la durée et les commandes de playlist',()=>{
  const base='https://www.youtube.com/@atelier',url=base+'/videos';
  const card=(id,title,duration)=>'<yt-lockup-view-model><a href="/watch?v='+id+'"><yt-thumbnail-badge-view-model><div class="ytBadgeShapeText">'+duration+'</div></yt-thumbnail-badge-view-model></a><yt-lockup-metadata-view-model><h3><a class="ytLockupMetadataViewModelTitle" aria-label="'+title+' 64 minutes" href="/watch?v='+id+'&t=30"><span>'+title+'</span></a></h3></yt-lockup-metadata-view-model></yt-lockup-view-model>';
  const html='<main><yt-tab-shape aria-selected="true" role="tab" tab-title="Vidéos">Vidéos</yt-tab-shape><ytd-rich-grid-renderer>'+
    card('aaaaaaaaaaa','Le départ','1:04:58')+card('bbbbbbbbbbb','1984','08:32')+
    '<yt-lockup-view-model><a href="/watch?v=hhhhhhhhhhh&list=PLabc">Tout lire</a></yt-lockup-view-model></ytd-rich-grid-renderer></main>';
  return inBrowser(html,profileSource(base,url),scenario(async check=>{
    const r=sample();check(r.items.length===2,'le bouton Tout lire est ignoré');
    check(r.items[0].name==='Le départ' && r.items[0].duration===3898,'titre et durée de 1 h 04 min 58 s');
    check(r.items[1].name==='1984' && r.items[1].duration===512,'titre réellement numérique et durée distincte');
  }));
});
test('YouTube : la route des directs affiche Accueil quand la chaîne ne possède pas cette rubrique',()=>{
  const base='https://www.youtube.com/@atelier',url=base+'/streams';
  const html='<main><yt-tab-shape role="tab" tab-title="Accueil" aria-selected="true">Accueil</yt-tab-shape><ytd-shelf-renderer><a href="/watch?v=aaaaaaaaaaa&list=PLabc">Tout lire</a><yt-lockup-view-model><h3><a href="/watch?v=bbbbbbbbbbb">Un autre auteur</a></h3></yt-lockup-view-model></ytd-shelf-renderer></main>';
  return inBrowser(html,profileSource(base,url),scenario(async check=>{
    const r=sample();check(r.unavailable && !r.items,'les playlists de la page d’accueil ne sont pas des rediffusions');
  }));
});
test('YouTube : titre différé ou manquant, requête publique limitée et nouvelle lecture du titre',()=>{
  const base='https://www.youtube.com/@atelier',url=base+'/videos';
  const card=(id,t)=>'<yt-lockup-view-model id="'+id+'"><a href="/watch?v='+id+'">'+t+'</a></yt-lockup-view-model>';
  const html='<main>'+card('aaaaaaaaaaa','1 04 58')+card('bbbbbbbbbbb','1:08:32')+'</main>';
  const fetcher=script('window.calls=[];window.fetch=async (u,o)=>{calls.push([String(u),o.credentials]);return u.searchParams.get("url").endsWith("aaaaaaaaaaa")?Response.json({title:"Le bon titre"}):new Response("",{status:404})};');
  return inBrowser(html,profileSource(base,url,fetcher),scenario(async check=>{
    let rows=(await sampleAsync()).items;
    check(rows[0].name==='Le bon titre' && rows[0].titleRank>0,'nom des métadonnées publiques');
    check(rows[1].titleRank===0 && rows[1].name==='Vidéo YouTube bbbbbbbbbbb','nom de secours');
    check(calls.length===2 && calls.every(c=>c[0].startsWith('https://www.youtube.com/oembed?') && c[1]==='omit'),'requêtes de titres délimitées');
    document.getElementById('bbbbbbbbbbb').insertAdjacentHTML('beforeend','<h3><a href="/watch?v=bbbbbbbbbbb">Un titre arrivé ensuite</a></h3>');
    rows=(await sampleAsync()).items;
    check(rows[1].name==='Un titre arrivé ensuite' && calls.length===2,'nouveau titre et cache');
  }));
});
test('catalogue YouTube : titre complété, choix personnel préservé et durée lisible',()=>{
  const base='https://www.youtube.com/@atelier';
  const html=source('catalogue.html').split('<body>')[1].split('<script')[0];
  const fixture=script('window.chrome={runtime:{getManifest:()=>({version:"1.6.4"})}};window.api=async()=>({folder:"/essai",format:"mkv",quality:"max"});');
  return inBrowser(html,fixture+script(source('profiles.js'))+script(bindPage(source('catalogue.js')+'\nwindow.addTestRows=add;window.testSelection=buildSelection;','chrome-extension://fixture/catalogue.html?profile='+encodeURIComponent(base))),scenario(async check=>{
    const row=(id,rank,name)=>({key:id,url:'https://www.youtube.com/watch?v='+id,kind:'video',name,titleRank:rank,duration:3898});
    addTestRows([row('aaaaaaaaaaa',0,'Vidéo YouTube aaaaaaaaaaa'),row('bbbbbbbbbbb',0,'Vidéo YouTube bbbbbbbbbbb')]);
    document.getElementById('all').click();
    let input=document.querySelectorAll('#items input[type=text]')[1];
    input.value='Mon titre';input.dispatchEvent(new Event('input'));
    addTestRows([row('aaaaaaaaaaa',3,'Jardin en hiver'),row('bbbbbbbbbbb',3,'Second jardin')]);
    addTestRows([row('aaaaaaaaaaa',0,'Vidéo YouTube aaaaaaaaaaa')]);
    const names=[...document.querySelectorAll('#items input[type=text]')].map(e=>e.value).join('|');
    check(names==='Jardin en hiver|Mon titre','noms actualisés et saisis '+names);
    check(document.getElementById('counts').textContent.startsWith('2 sur 2') && document.getElementById('items').textContent.includes('Durée 1:04:58'),'sélection et durée affichée');
    check(testSelection().rows[1].name==='Mon titre','le lot conserve la saisie');
  }));
});

test('X.com : une vignette signale un album, une vignette ambiguë est vérifiée aussi',()=>{
  const base='https://x.com/atelier',url=base+'/media';
  const tile=(author,id,badge)=>'<div role="listitem"><div role="link" data-href="/'+author+'/status/'+id+'"><a href="/'+author+'/status/'+id+'"></a>'+
    '<a href="/'+author+'/status/'+id+'/photo/1"><img src="https://pbs.twimg.com/media/photo'+id+'?format=jpg"></a>'+badge+'</div></div>';
  const badge='<svg aria-label="Plusieurs photos"></svg>';
  const html='<main>'+tile('atelier',501,badge)+tile('atelier',502,'')+tile('autre',503,badge)+'</main>';
  return inBrowser(html,profileSource(base,url,script(bindPage(source('x-page.js'),url))),scenario(async check=>{
    const r=sample();
    check(r.items.length===2 && r.albums.join()==='https://x.com/atelier/status/501','album du profil reconnu');
    check(r.previews.join()==='https://x.com/atelier/status/502','vignette isolée à vérifier');
  }));
});

test('X.com : trois positions de l’album, image différée, réponses et suggestions exclues',()=>{
  const base='https://x.com/atelier',url=base+'/status/501';
  const photo=(author,id,slot,attr)=>'<a href="/'+author+'/status/'+id+'/photo/'+slot+'"><img '+attr+'="https://pbs.twimg.com/media/image'+slot+'?format=jpg" alt="Photo"></a>';
  const html='<main>'+photo('atelier',501,1,'src')+photo('atelier',501,2,'data-src')+photo('atelier',501,3,'srcset')+
    '<div role="feed">'+photo('voisin',911,1,'src')+photo('voisin',911,2,'src')+'</div><aside>'+photo('atelier',501,27,'src')+'</aside></main>';
  return inBrowser(html,profileSource(base,url,script(bindPage(source('x-page.js'),url))),scenario(async check=>{
    const r=sample();
    check(r.expected===3 && r.items.map(i=>i.key).join()==='501/1,501/2,501/3','les trois pièces de la publication');
    check(r.items.every(i=>i.kind==='photo' && i.asset.includes('/media/image'+i.slot)),'lien de chaque fichier');
  }));
});

test('YouTube : plusieurs grilles de Shorts sur le même profil',()=>{
  const base='https://www.youtube.com/@atelier',url=base+'/shorts';
  const grid=id=>'<ytd-rich-grid-renderer><ytd-reel-shelf-renderer><ytm-shorts-lockup-view-model><a href="'+
    'https://www.youtube.com/shorts/'+id+'" title="Un film court">Un film court</a></ytm-shorts-lockup-view-model></ytd-reel-shelf-renderer></ytd-rich-grid-renderer>';
  const html='<main><span role="tab" aria-selected="true">Shorts</span>'+grid('aaaaaaaaaaa')+grid('bbbbbbbbbbb')+
    '<aside>'+grid('ccccccccccc')+'</aside></main>';
  return inBrowser(html,profileSource(base,url),scenario(async check=>{
    const rows=sample().items;check(rows.length===2 && rows.every(r=>r.kind==='short'),'les deux grilles visibles et aucune suggestion');
  }));
});

test('catalogue : maximum de 100, choix manuels, diminuer, mémoriser et enlever le plafond',()=>{
  const base='https://www.youtube.com/@atelier',html=source('catalogue.html').split('<body>')[1].split('<script')[0];
  const fixture=script('window.prefs={};window.chrome={runtime:{getManifest:()=>({version:"1.6.4"})},storage:{local:{get:async()=>prefs,set:async o=>Object.assign(prefs,o)}}};window.api=async()=>({folder:"/essai",format:"mkv",quality:"max"});');
  const js=source('catalogue.js')+'\nwindow.seed=add;window.selection=buildSelection;window.restore=loadLimit;';
  return inBrowser(html,fixture+script(source('profiles.js'))+script(bindPage(js,'chrome-extension://fixture/catalogue.html?profile='+encodeURIComponent(base))),scenario(async(check,until)=>{
    const by=id=>document.getElementById(id);
    const rows=(n,start=0)=>Array.from({length:n},(_,i)=>{const k=i+start,id=String(k).padStart(11,'0');
      return {key:id,url:'https://www.youtube.com/watch?v='+id,kind:'video',name:'Essai '+k,protected:k===1};});
    seed(rows(121));await until(()=>!by('all').disabled);by('all').click();
    check(selection().limit===100 && selection().rows.length===100 && by('counts').textContent.includes('sur 121'),'100 par défaut sur 121');
    by('next').click();by('next').click();by('items').querySelectorAll('[type=checkbox]')[25].click();
    check(selection().rows.length===100,'cocher au-delà du maximum');
    by('file-limit').value='3';by('file-limit').dispatchEvent(new Event('input'));by('file-limit').dispatchEvent(new Event('change'));
    check(by('save').disabled && by('counts').textContent.startsWith('100 sur 121'),'choix gardés tant que le dépassement est à résoudre');
    by('all').click();
    check(selection().rows.map(r=>r.name).join()==='Essai 0,Essai 2,Essai 3','maximum sur éléments disponibles');
    seed(rows(90,121));check(selection().rows.length===3 && by('counts').textContent.includes('sur 211'),'ajouts visibles après le maximum');
    by('file-limit').value='0';by('file-limit').dispatchEvent(new Event('input'));check(by('save').disabled,'zéro invalide dans le champ');
    by('file-limit').value='3';by('file-limit').dispatchEvent(new Event('change'));
    by('unlimited').click();by('all').click();
    check(selection().limit===0 && selection().rows.length===210,'sans limite et 210 disponibles');
    await until(()=>prefs.channelFileLimit?.unlimited===true);
    check(prefs.channelFileLimit.files===3,'réglage sauvegardé');
    by('unlimited').click();await until(()=>prefs.channelFileLimit.unlimited===false);
    check(by('file-limit').value==='3' && by('save').disabled,'le dernier nombre est conservé');
  }));
});

test('catalogue YouTube : pages successives de l’index, doublons, pause et maximum mémorisé',()=>{
  const base='https://www.youtube.com/@atelier',html=source('catalogue.html').split('<body>')[1].split('<script')[0];
  const fixture=script('('+function(){
    window.requests=[];
    const row=n=>({id:String(n).padStart(11,'0'),title:'Titre '+n,duration:31});
    window.chrome={runtime:{getManifest:()=>({version:'1.6.4'}),sendMessage:async m=>({ok:true,empty:m.op==='sample'})},
      storage:{local:{get:async()=>({channelFileLimit:{files:3,unlimited:false}})}}};
    window.api=async m=>{
      requests.push(m);
      if(m.type==='queue-info')return {folder:'/essai',format:'mp4',quality:'max'};
      if(m.type!=='index-read')return {};
      if(m.paused)return {cursor:m.cursor,rows:[],done:false};
      if(m.section==='videos' && m.cursor===0)return {cursor:50,rows:Array.from({length:50},(_,n)=>row(n)),done:false};
      if(m.section==='videos')return {cursor:130,rows:Array.from({length:81},(_,n)=>row(n+49)),done:true};
      if(m.section==='shorts')return {cursor:2,rows:[row(4),row(130)],done:true};
      return {cursor:1,rows:[{...row(131),live_status:'is_upcoming'}],done:true};
    };
  }.toString()+')();');
  return inBrowser(html,fixture+script(source('profiles.js'))+script(bindPage(source('catalogue.js'),'chrome-extension://fixture/catalogue.html?profile='+encodeURIComponent(base))),scenario(async(check,until)=>{
    const by=id=>document.getElementById(id);await until(()=>by('file-limit').value==='3');
    by('scan').click();await until(()=>by('counts').textContent.includes('sur 50'));
    by('pause-scan').click();await until(()=>requests.some(m=>m.type==='index-read' && m.paused));
    by('all').click();by('pause-scan').click();
    await until(()=>by('scan').textContent==='Rechercher à nouveau');
    check(by('counts').textContent.startsWith('3 sur 132'),'3 choisis et 132 distincts '+by('counts').textContent);
    check(requests.filter(m=>m.type==='index-close').length===3 && by('source-status').textContent.includes('132'),'3 index libérés');
    by('save').click();await until(()=>requests.some(m=>m.type==='channel-commit'));
    const part=requests.find(m=>m.type==='channel-part');check(part.limit===3 && part.items.length===3,'plafond et noms transmis');
  }));
});

test('X.com : la page suivante arrive après deux relances, les albums gardent leurs propres positions',()=>{
  const base='https://x.com/atelier',html=source('catalogue.html').split('<body>')[1].split('<script')[0];
  const fixture=script('('+function(){
    const base='https://x.com/atelier', gallery=base+'/media';
    const photo=(id,slot)=>({key:id+'/'+slot,post:base+'/status/'+id,slot,kind:'photo',name:'Photo '+id+' - '+slot,
      asset:'https://pbs.twimg.com/media/'+id+'_'+slot+'?format=jpg'});
    window.qa={opens:0,nudges:0,advanced:0,details:new Set(),finished:false};
    window.chrome={runtime:{getManifest:()=>({version:'1.6.4'}),sendMessage:async m=>{
      if(m.op==='open'){if(m.url===gallery)qa.opens++;return {ok:true};}
      if(m.op==='retry-edge'){qa.nudges++;return {ok:true};}
      if(m.op==='advance'){qa.advanced++;return {ok:true};}
      if(m.op!=='sample')return {ok:true};
      if(m.url.includes('/status/')){
        const id=m.url.split('/').pop();qa.details.add(id);
        const slots=id==='501'?[1,2,3]:[1,2];
        return {ok:true,items:slots.map(s=>photo(id,s)),markers:[id],expected:slots.length};
      }
      if(m.url!==gallery || qa.finished)return {ok:true,empty:true};
      const id=qa.opens>1 && qa.nudges>=2?'502':'501';
      if(id==='502')qa.finished=true;
      return {ok:true,items:[photo(id,1)],albums:[base+'/status/'+id],markers:[id],top:0,height:500,atEnd:true};
    }}};
    window.api=async()=>({folder:'/essai',format:'mp4',quality:'max'});
  }.toString()+')();');
  const js='(function(Date){'+source('catalogue.js')+'})(class extends Date{static now(){return window.Date.now()*6}});';
  return inBrowser(html,fixture+script(source('profiles.js'))+script(bindPage(js,'chrome-extension://fixture/catalogue.html?profile='+encodeURIComponent(base))),scenario(async(check,until)=>{
    const by=id=>document.getElementById(id);by('scan').click();await until(()=>by('scan').textContent==='Rechercher à nouveau');
    check(by('counts').textContent.startsWith('0 sur 5'),'trois puis deux fichiers '+by('counts').textContent);
    check(qa.opens===2 && qa.nudges>=2 && qa.advanced>0,'défilement poursuivi sans rouvrir le profil');
    check(qa.details.size===2 && !by('scan-status').textContent.includes('limites'),'deux publications vérifiées');
  }));
});

test('X.com : une affiche de vidéo sans lecteur fournit une vidéo et sa position',()=>{
  const base='https://x.com/atelier',url=base+'/media?filter=video';
  const tile='<div role="listitem"><a href="/atelier/status/872/video/2"><img alt="Aperçu" src="https://pbs.twimg.com/ext_tw_video_thumb/872/img/affiche.jpg"></a></div>';
  return inBrowser('<main>'+tile+'</main>',profileSource(base,url,script(bindPage(source('x-page.js'),url))),scenario(async check=>{
    const result=sample();
    check(result.items.length===1 && result.items[0].key==='872/2' && result.items[0].kind==='video','vidéo à la bonne position');
    check(!result.items[0].asset && result.previews.includes('https://x.com/atelier/status/872'),'affiche exclue des fichiers et vérification programmée');
  }));
});

test('YouTube : un carrousel réutilise la même image et revient à la première',()=>{
  const base='https://www.youtube.com/@atelier',url=base+'/posts';
  const html='<main><ytd-backstage-post-renderer><a href="https://www.youtube.com/post/Publication01">Publication</a><p id="content-text">Trois images</p>'+
    '<ytd-post-multi-image-renderer><img src="https://yt3.ggpht.com/image1=w100"><button aria-label="Image suivante">→</button></ytd-post-multi-image-renderer></ytd-backstage-post-renderer></main>';
  return inBrowser(html,profileSource(base,url),scenario(async check=>{
    let n=1,clicks=0;
    document.querySelector('button').onclick=()=>{n=n%3+1;clicks++;document.querySelector('img').src='https://yt3.ggpht.com/image'+n+'=w300';};
    const results=[sample(),sample(),sample(),sample()];
    const slots=results.map(r=>r.items[0]?.slot).join();
    check(slots==='1,2,3,1','positions du carrousel '+slots+' après '+clicks+' transitions');
    check(clicks===3 && !results[3].holdScroll,'fin du carrousel cyclique');
  }));
});
