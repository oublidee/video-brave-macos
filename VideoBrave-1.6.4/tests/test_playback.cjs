/* Exécute les scripts réels du worker et de l’enregistreur avec les API de Brave simulées. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {randomUUID} = require('node:crypto');
const ext = path.join(__dirname, '..', 'Extension');
const source = name => fs.readFileSync(path.join(ext, name), 'utf8');
const watch = 'https://www.youtube.com/watch?v=abcdefghijk';
const origin = 'chrome-extension://fixture/';
function events() {
  const handlers = new Set();
  return {addListener:fn => handlers.add(fn),removeListener:fn => handlers.delete(fn),
          fire:(...args) => [...handlers].map(fn => fn(...args)), size:() => handlers.size};
}
function message(bus, body, sender) {
  return new Promise(resolve => {
    const returns = bus.fire(body,sender,resolve);
    if (!returns.includes(true)) resolve(undefined);
  });
}
async function waitFor(check) {
  for (let i=0; i<100; i++) {
    if (check()) return;
    await new Promise(ok => setImmediate(ok));
  }
  assert.fail('L’opération asynchrone n’a pas abouti.');
}
function environment(config={}) {
  const workerBus=events(), pageBus=events(), recorderBus=events(), updated=events(), removed=events();
  const timers=new Map(), commands=[], chunks=[];
  const recorderStates=[];
  let nextTimer=0, issued=0, hasDocument=false, stopRequested=false, paused=false;
  const tab={id:7,active:true,title:'Vidéo de test',url:config.url || watch};
  const pageUrl=new URL(tab.url);
  const win=new EventTarget();
  const video=Object.assign(new EventTarget(),{paused:false,ended:false,readyState:4,videoWidth:1280,
    pause(){this.paused=true;},async play(){this.paused=false;},
    currentTime:3,duration:20,isConnected:true,clientWidth:320,clientHeight:180,
    getBoundingClientRect:()=>({left:0,top:0,right:320,bottom:180}),
    closest:()=>config.ad ? {} : null,...config.video});
  const player={closest:selector => selector.includes('video-id') ? {getAttribute:()=>config.actualId || 'abcdefghijk'} : null,
                matches:()=>!!config.gated,querySelectorAll:()=>[video]};
  const common={URL,AbortController,AbortSignal,crypto:{randomUUID},
    setInterval:(fn,delay)=>{timers.set(++nextTimer,{fn,delay});return nextTimer;},clearInterval:n=>timers.delete(n)};
  const page=vm.createContext({...common,document:{querySelector:()=>config.noPlayer ? null : player,querySelectorAll:()=>[video]},
    window:win,location:pageUrl,innerWidth:1000,innerHeight:900,getComputedStyle:()=>({visibility:'visible'}),
    chrome:{runtime:{onMessage:pageBus,sendMessage:m=>message(workerBus,m,{tab})}}});
  class Recorder {
    static isTypeSupported() {return true;}
    constructor(){this.state='inactive';}
    pause(){this.state='paused';recorderStates.push(this.state);}
    resume(){this.state='recording';recorderStates.push(this.state);}
    start() {this.state='recording';}
    stop() {
      this.state='inactive';
      this.ondataavailable({data:new Blob(['fragment'])});
      this.onstop();
    }
  }
  class Sound {
    createMediaStreamSource(){return {connect(){}};}
    async close(){}
    async resume(){}
  }
  const track=Object.assign(new EventTarget(),{stop(){}});
  const stream={getVideoTracks:()=>[track],getTracks:()=>[track]};
  const recorder=vm.createContext({...common,Blob,AudioContext:Sound,MediaRecorder:Recorder,
    navigator:{mediaDevices:{getUserMedia:async()=>stream}},
    chrome:{runtime:{onMessage:recorderBus,sendMessage:m=>message(workerBus,m,{url:origin+'recorder.html'})}},
    fetch:async(url,opts)=>{
      if(url==='connexion.json')return {json:async()=>({token:'test',port:12345})};
      if(url.endsWith('/capture')){chunks.push(opts.body.size);return {ok:true,json:async()=>({})};}
      const cmd=JSON.parse(opts.body);commands.push(cmd);
      const result=cmd.type==='capture-start'?{id:'one'}:cmd.type==='capture-control'?{stop:stopRequested,pause:paused}:{};
      return {ok:true,json:async()=>result};
    }});
  vm.runInContext(source('recorder.js'),recorder);
  const chrome={runtime:{getURL:name=>origin+name,onMessage:workerBus,
      getContexts:async()=>hasDocument ? [{}] : [],sendMessage:m=>message(recorderBus,m,{url:origin+'capture-worker.js'})},
    offscreen:{createDocument:async()=>{hasDocument=true;}},
    tabs:{get:async()=>tab,onUpdated:updated,onRemoved:removed,sendMessage:async(id,m)=>message(pageBus,m,{})},
    tabCapture:{getMediaStreamId:async()=>{issued++;if (config.endDuringStart) video.dispatchEvent(new Event('ended'));return 'synthetic-stream';}},
    scripting:{executeScript:async req=>{
      if (req.files?.includes('x-page.js')) {
        page.videoBraveX={arm:(id,key)=>{page.guardKey=key;return config.guardError || '';}};return [{}];
      }
      page.args=req.args;
      return [{result:vm.runInContext('('+req.func.toString()+')(...args)',page)}];
    }}};
  const worker=vm.createContext({...common,chrome});
  worker.importScripts=name=>vm.runInContext(source(name),worker);
  vm.runInContext(source('capture-worker.js'),worker);
  return {commands,chunks,video,updated,pageBus,timers,recorderStates,issued:()=>issued,
    hold:async value=>{paused=value;for (const clock of timers.values()) if (clock.delay===900) await clock.fn();},
    start:(params={})=>message(workerBus,{target:'capture-worker',type:'start',kind:'youtube-playback',url:watch,tabId:7,...params},{url:origin+'popup.html'}),
    finish:async()=>{
      stopRequested=true;
      for(const clock of timers.values()) if(clock.delay===900) await clock.fn();
    }};
}

test('la lecture conserve l’identifiant YouTube et se termine avec le lecteur',async()=>{
  const h=environment({url:watch+'&list=exemple&t=12'});
  assert.equal((await h.start()).ok,true);
  assert.equal(h.issued(),1);
  assert.equal(h.commands[0].url,watch);
  assert.equal(h.commands[0].kind,'youtube-playback');
  h.video.dispatchEvent(new Event('ended'));
  await waitFor(()=>h.commands.some(c=>c.type==='capture-end') && h.pageBus.size()===0);
  assert.deepEqual(h.chunks,[8]);
  assert.equal(h.timers.size,0);
});
test('un lecteur bloqué, en pause, protégé ou sur une annonce ne démarre pas la capture',async()=>{
  for (const opts of [{noPlayer:true},{gated:true},{video:{paused:true}},{video:{mediaKeys:{}}},{ad:true},
                      {actualId:'zzzzzzzzzzz'},{url:'https://example.org/'},{url:watch.replace('abcdefghijk','zzzzzzzzzzz')}]) {
    const h=environment(opts);
    assert.ok((await h.start()).error);
    assert.equal(h.issued(),0);
    assert.equal(h.commands.length,0);
    assert.equal(h.timers.size,0);
  }
});
test('navigation, paramètres de la même vidéo et ouverture d’une autre page',async()=>{
  const h=environment();await h.start();
  h.updated.fire(7,{url:watch+'&t=7'});await new Promise(ok=>setImmediate(ok));
  assert.equal(h.commands.some(c=>c.type==='capture-end'),false);
  h.updated.fire(7,{url:'https://example.org/'});
  await waitFor(()=>h.commands.some(c=>c.type==='capture-end') && !h.pageBus.size());
});
test('fin pendant le démarrage et arrêt par Terminer et garder',async()=>{
  const early=environment({endDuringStart:true});
  assert.ok((await early.start()).error);
  assert.equal(early.commands.length,0);
  const h=environment();await h.start();
  assert.ok((await h.start()).error);
  assert.equal(h.issued(),1);
  await h.finish();
  await waitFor(()=>h.commands.some(c=>c.type==='capture-end') && !h.pageBus.size());
});
test('retour au début d’un Short en boucle',async()=>{
  const h=environment({url:'https://www.youtube.com/shorts/abcdefghijk',video:{currentTime:19.8}});
  assert.equal((await h.start()).ok,true);
  h.video.currentTime=.1;h.video.dispatchEvent(new Event('timeupdate'));
  await waitFor(()=>h.commands.some(c=>c.type==='capture-end') && !h.pageBus.size());
});
test('le LIVE TikTok utilise toujours son mode de capture',async()=>{
  const h=environment({url:'https://www.tiktok.com/@exemple/live?lang=fr'});
  assert.equal((await h.start({kind:'tiktok-live'})).ok,true);
  assert.equal(h.commands[0].kind,'tiktok-live');
  assert.equal(h.commands[0].url,'https://www.tiktok.com/@exemple/live');
  await h.finish();
  await waitFor(()=>h.commands.some(c=>c.type==='capture-end'));
});

const xURL='https://x.com/atelier/status/12345';
const xMedia={post:xURL,key:'12345/1',slot:1,kind:'live',audio:'yes',name:'Direct démo'};
test('direct X.com dans le même onglet et arrêt commandé après vidage des fragments',async()=>{
  const h=environment({url:xURL});
  const stopAt=1900000000;
  assert.equal((await h.start({kind:'x-live',url:xURL,media:xMedia,stopAt})).ok,true);
  const added=h.commands[0];
  assert.equal(added.kind,'x-live');assert.equal(added.media.key,xMedia.key);assert.equal(added.stopAt,stopAt);
  await h.finish();await waitFor(()=>h.commands.some(m=>m.type==='capture-end'));
  assert.deepEqual(h.chunks,[8]);
});
test('le worker X.com vérifie la page et transmet le refus du lecteur',async()=>{
  for (const opts of [{url:'https://example.org/'},{url:xURL,guardError:'Active le son dans le lecteur X.com.'}]) {
    const h=environment(opts);
    assert.ok((await h.start({kind:'x-playback',url:xURL,media:xMedia})).error);
    assert.equal(h.issued(),0);
  }
});
test('la file suspend le lecteur et la capture ensemble, puis finalise même en pause',async()=>{
  const h=environment();
  await h.start();
  await h.hold(true);await h.hold(true);
  assert.equal(h.video.paused,true);
  await h.hold(false);
  assert.equal(h.video.paused,false);
  await h.hold(true);
  assert.deepEqual(h.recorderStates,['paused','recording','paused']);
  await h.finish();
  await waitFor(()=>h.commands.some(c=>c.type==='capture-end'));
  assert.deepEqual(h.chunks,[8]);
});
test('la pause de la file laisse le LIVE TikTok enregistrer',async()=>{
  const h=environment({url:'https://www.tiktok.com/@exemple/live'});
  await h.start({kind:'tiktok-live'});
  await h.hold(true);
  assert.deepEqual(h.recorderStates,[]);
  await h.finish();
  await waitFor(()=>h.commands.some(c=>c.type==='capture-end'));
});
