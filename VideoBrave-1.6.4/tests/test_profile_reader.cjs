/* Le catalogue dispose de son propre onglet de lecture et survit au repos du worker. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=name=>fs.readFileSync(path.join(__dirname,'..','Extension',name),'utf8');
test('adresses canoniques des chaînes et exclusions des accueils et publications',()=>{
  const ctx=vm.createContext({URL,TextEncoder});vm.runInContext(source('profiles.js'),ctx);
  const {identify,sections,album}=ctx.VBProfiles;
  const yt=identify('https://m.youtube.com/@Café/shorts?lang=fr');
  assert.equal(yt.base,'https://www.youtube.com/@Caf%C3%A9');
  assert.equal(sections(yt,{}).length,4);
  assert.equal(identify('https://www.youtube.com/channel/UC'+'a'.repeat(22)+'/about').site,'youtube');
  const x=identify('https://twitter.com/atelier/media');
  assert.equal(x.service,'X.com');
  const paths=opts=>Array.from(sections(x,opts),s=>s.url.replace(x.base,''));
  assert.deepEqual(paths({}),['/media','/media?filter=video','/media?filter=live','']);
  assert.deepEqual(paths({replies:true,reposts:true}).slice(-2),['/with_replies','/reposts']);
  assert.equal(identify(x.base+'/reposts').base,x.base);
  assert.equal(album(x,x.base+'/status/123'),true);
  assert.equal(album(x,'https://x.com/voisin/status/123'),false);
  assert.equal(album(x,'https://x.com/voisin/status/123',true),true);
  assert.equal(album(x,x.base+'/status/123/photo/1'),false);
  assert.equal(album(x,'https://x.com@ailleurs.example/atelier/status/123',true),false);
  const title=ctx.VBProfiles.safeName('📸'.repeat(120),'?',120);
  assert.ok(title.length>20 && new TextEncoder().encode(title).length<=198);

  const tiktok=identify('https://www.tiktok.com/@atelier');
  assert.equal(album(tiktok,'https://www.tiktok.com/@atelier/photo/123'),true);
  assert.equal(album(tiktok,'https://www.tiktok.com/@autre/photo/123'),false);
  for (const url of ['https://x.com/home','https://x.com/intent','https://x.com/a/status/12','https://www.youtube.com/watch?v=abcdefghijk','https://www.tiktok.com/@a/video/12','https://www.youtube.com.evil.example/@a','https://user@x.com/test']) assert.equal(identify(url),null,url);
});
test('lecture limitée au profil, onglet privé au catalogue, nettoyage et réveil du worker',async()=>{
  const page='chrome-extension://fixture/catalogue.html';
  const base='https://x.com/atelier';
  const sender={url:page+'?profile='+encodeURIComponent(base),tab:{id:5,openerTabId:4}};
  const storage={},tabs=new Map(),commands=[];
  let id=80,listener,onRemoved;
  const chrome={runtime:{getURL:n=>'chrome-extension://fixture/'+n,onMessage:{addListener:fn=>listener=fn}},
    storage:{session:{get:async k=>({[k]:storage[k]}),set:async o=>Object.assign(storage,o),remove:async k=>{delete storage[k];}}},
    tabs:{onRemoved:{addListener:fn=>onRemoved=fn},create:async opts=>{commands.push(opts);tabs.set(++id,{id,status:'complete'});return {id};},
      remove:async n=>{tabs.delete(n);},get:async n=>{if(!tabs.has(n))throw Error();return tabs.get(n);},
      update:async(n,o)=>{commands.push(o);Object.assign(tabs.get(n),o);},sendMessage:async(n,m)=>({items:[m.op],tab:n,
        albums:m.op==='sample'?['https://x.com/cite/status/43']:[]})}};
  const boot=()=>{const ctx=vm.createContext({URL,chrome});for(const f of ['profiles.js','profile-reader.js'])vm.runInContext(source(f),ctx);};
  const call=(op,url=base,nonce='nonce',options={})=>new Promise(resolve=>listener({target:'profile-reader',op,url,nonce,options},sender,resolve));
  boot();
  assert.equal(listener({target:'profile-reader',op:'open'},{url:'https://x.com/atelier',tab:{id:9}},()=>{}),undefined);
  assert.equal((await call('open','https://x.com/voisin')).ok,false);
  assert.equal(tabs.size,0);
  assert.equal((await call('sample-open')).tab,4);
  assert.equal((await call('open',base+'/reposts')).ok,false);
  assert.equal((await call('open',base+'/media?filter=other')).ok,false);
  assert.equal((await call('open')).ok,true);
  assert.equal(commands[0].active,false);assert.equal(commands[1].muted,true);
  const first=id;
  boot();
  assert.equal((await call('sample')).tab,first);
  assert.equal((await call('open',base+'/with_replies','nonce',{replies:true})).ok,true);
  assert.equal((await call('show',base+'/with_replies','nonce',{replies:true})).ok,true);
  assert.equal(tabs.get(first).active,true);
  assert.equal((await call('show',base,'autre')).ok,false);
  assert.equal(tabs.size,1);
  assert.equal((await call('sample',base,'autre')).ok,false);
  assert.equal((await call('open','https://x.com/inconnu/status/1')).ok,false);
  assert.equal((await call('open','https://x.com/cite/status/43')).ok,true);
  const second=id;
  assert.notEqual(second,first);assert.equal(tabs.size,2);
  assert.equal((await call('open',base+'/status/44')).ok,true);
  assert.equal(id,second);
  assert.equal((await call('sample',base+'/status/44')).tab,second);
  assert.equal((await call('advance',base+'/with_replies','nonce',{replies:true})).tab,first);
  await call('open',base,'neuf');
  assert.equal(tabs.has(first),false);
  assert.equal(tabs.has(second),false);
  onRemoved(sender.tab.id);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(tabs.size,0);assert.deepEqual(storage,{});
});
