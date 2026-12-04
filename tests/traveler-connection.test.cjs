const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'../p7network.js'),'utf8');
const url = 'https://script.google.com/macros/s/fixture/exec?resource=transport&group=ours%2Call&callback=old';
const success={success:true,data:[]};
const reply=(data=success,type='application/json; charset=utf-8',status=200)=>({
  ok:status>=200&&status<300,status,headers:{get:()=>type},json:async()=>data});
function network(fetch,online=true) {
 const ctx={window:{},navigator:{onLine:online},fetch,URL,AbortController,setTimeout,clearTimeout};
 vm.runInNewContext(script,ctx);
 return ctx.window.TRAVEL_PLANNER_NETWORK;
}
test('reads JSON with no Google cookies or JSONP callback, follows redirect, preserves group and resource',async()=>{
 const api=network((actual,opts)=>{
   assert.equal(actual.searchParams.get('resource'),'transport');
   assert.equal(actual.searchParams.get('group'),'ours,all');
   assert.equal(actual.searchParams.has('callback'),false);
   assert.equal(opts.credentials,'omit');
   assert.equal(opts.redirect,'follow');
   assert.equal(opts.mode,'cors');
   return reply();
 });
 assert.equal(await api.read(url),success);
});
for(const transient of [async()=>{throw new TypeError('network');},async()=>reply(null,'text/html',503),
  async(_,opts)=>new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(new Error('abort')),{once:true}))]){
 test('one reconnect attempt can recover transient failure',async()=>{
  let calls=0; const api=network((...args)=>++calls===1?transient(...args):reply());
  assert.equal(await api.read(url,40),success);assert.equal(calls,2);
 });
}
test('never interprets a login HTML page as data or retries with credentials',async()=>{
 let calls=0; const api=network(()=>{calls++;return reply(null,'text/html');});
 await assert.rejects(api.read(url),{code:'TRAVELER_RESPONSE'});assert.equal(calls,1);
});
test('actual denial remains denied and does not retry across auth boundaries',async()=>{
 let calls=0;const api=network(()=>{calls++;return reply(null,'text/html',403);});
 await assert.rejects(api.read(url),{code:'TRAVELER_ACCESS'});assert.equal(calls,1);
});
test('offline does not attempt any network call',async()=>{
 const api=network(()=>assert.fail('no request expected'),false);
 await assert.rejects(api.read(url),{code:'TRAVELER_OFFLINE'});
});
