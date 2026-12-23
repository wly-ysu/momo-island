import {test} from 'node:test';
import assert from 'node:assert/strict';
import {serve} from '../netlify/functions/island.mjs';

const host = 'https://cat.example';
const service = 'https://island.internal.chatgpt.site';
const counts = {kitty:2,ragdoll:3,puppy:5,silver:0,bunny:1};
const value = {online:'1'.repeat(32),pet:'kitty',mark:'2'.repeat(32)};
const call = (payload=value, origin=host) => new Request(host+'/api/island', {
  method:'POST', headers:{'Content-Type':'application/json',origin,'cookie':'private=never','authorization':'unused'},
  body:JSON.stringify(payload)
});

test('the new URL only passes anonymous fields to the original statistics service',async()=>{
  let received;
  const resp=await serve(call({...value,extra:'ignored'}),service,async(url,params)=>{
    received={url,params};
    return Response.json({online:4,counts:{...counts,other:0},internal:service},{headers:{Location:service,'Set-Cookie':'x=y'}});
  });
  assert.equal(received.url.href,service+'/api/island');
  assert.equal(received.params.redirect,'error');
  assert.deepEqual(received.params.headers,{'content-type':'application/json',origin:service});
  assert.deepEqual(JSON.parse(received.params.body),value);
  assert.equal(resp.status,200);
  assert.equal(resp.headers.get('location'),null);
  assert.equal(resp.headers.get('set-cookie'),null);
  assert.deepEqual(await resp.json(),{online:4,counts});
});

test('no cross-site write, invalid token, oversized body or uncontrolled target',async()=>{
  let sent=0;
  const send=()=>{sent++};
  assert.equal((await serve(call(value,'https://elsewhere.example'),service,send)).status,403);
  assert.equal((await serve(call({...value,pet:'dragon'}),service,send)).status,400);
  assert.equal((await serve(call({...value,mark:value.online}),service,send)).status,400);
  assert.equal((await serve(call({online:'x'.repeat(300)}),service,send)).status,413);
  assert.equal((await serve(call(),host,send)).status,503);
  assert.equal((await serve(call(),undefined,send)).status,503);
  assert.equal(sent,0);
});

test('read-only requests do not record visits and never show invented counts',async()=>{
  const get=new Request(host+'/api/island');
  const good=await serve(get,service,async(_url,options)=>{
    assert.equal(options.method,'GET');
    assert.equal(options.body,undefined);
    return Response.json({online:1,counts});
  });
  assert.deepEqual(await good.json(),{online:1,counts});
  const bad=await serve(get,service,async()=>Response.json({online:1}));
  assert.equal(bad.status,502);
  assert.deepEqual(await bad.json(),{error:'upstream'});
});
