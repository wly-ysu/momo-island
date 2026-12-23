import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../worker/index.js';

const origin = 'https://island.test';
const route = origin + '/api/island';
const id = digit => digit.repeat(32);
const mark = (pet='kitty', token='a', active='1') => ({online:id(active), pet, mark:id(token)});
function context(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync(new URL('../drizzle/0000_island_visits.sql',import.meta.url),'utf8'));
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        params:[],
        bind(...args) {
          this.params = Object.fromEntries(args.map((v,index)=>['?'+(index+1),v]));
          return this;
        },
        run() {
          return {results:this.params.length===0?stmt.all():stmt.all(this.params)};
        }
      };
    },
    async batch(queries) {
      db.exec('BEGIN');
      try {
        const data=queries.map(q=>q.run());
        db.exec('COMMIT');
        return data;
      } catch(error) {db.exec('ROLLBACK');throw error;}
    }
  };
  return {
    db,
    get: async()=> (await worker.fetch(new Request(route), {DB})).json(),
    post: (body,headers={})=> worker.fetch(new Request(route,{
      method:'POST', headers:{origin,'Content-Type':'application/json',...headers},
      body:JSON.stringify(body)
    }),{DB})
  };
}

test('no synthetic activity, repeated petting and overlapping tabs count once',async t=>{
  const {get, post} = context(t);
  const counts = {kitty:0,ragdoll:0,puppy:0,silver:0,bunny:0};
  assert.deepEqual(await get(),{online:0, counts});
  const pings = await Promise.all(Array.from({length:20},()=>post({online:id('1')})));
  assert(pings.every(p=>p.status===200));
  assert.deepEqual(await get(),{online:1, counts});
  const r = await Promise.all(Array.from({length:40},()=>post(mark())));
  assert(r.every(p=>p.status===200 && p.headers.get('cache-control').includes('no-store')));
  assert.deepEqual(await get(),{online:1,counts:{...counts,kitty:1}});
  await post(mark('bunny','b'));
  await post(mark('bunny','c','2'));
  assert.deepEqual(await get(),{online:2,counts:{...counts,kitty:1,bunny:2}});
});

test('only the public island can forward browser activity to the existing DB',async t=>{
  const {get, post} = context(t);
  const origin = 'https://momodao.netlify.app';
  const same = {origin, 'sec-fetch-site':'same-origin'};
  const first = await get();
  for(const other of ['', 'null', 'http://momodao.netlify.app',
      'https://other.netlify.app', origin+'.example', origin+':444']) {
    assert.equal((await post(mark(),{...same,origin:other})).status,403);
  }
  assert.equal((await post(mark(),{origin,'sec-fetch-site':'cross-site'})).status,403);
  assert.equal((await post({},same)).status,400);
  assert.deepEqual(await get(),first);
  assert.equal((await post(mark('puppy'),same)).status,200);
  assert.equal((await post(mark('puppy'))).status,200);
  assert.deepEqual(await get(),{online:1,counts:{...first.counts,puppy:1}});
});

test('presence expires, pet counts stay, and only aggregates are returned',async t=>{
  const {db,get,post} = context(t);
  await post(mark('silver'));
  db.exec('UPDATE online_visitors SET last_seen=unixepoch()-60');
  const old = await get();
  assert.equal(old.online,0);
  assert.equal(old.counts.silver,1);
  const fresh=await (await post({online:id('3')})).json();
  assert.deepEqual(fresh,{...old,online:1});
  assert.equal(db.prepare('SELECT count(*) AS n FROM online_visitors').get().n,1);
  assert(!JSON.stringify(fresh).includes(id('a')));
  await post(mark('silver'));
  assert.equal((await get()).counts.silver,1);
});

test('unknown animals, forged totals, malformed IDs and cross-origin writes are rejected',async t=>{
  const {get, post} = context(t);
  const initial=await get();
  for (const body of [null, {online:1}, {online:id('3'),pet:'kitty'},
    {pet:'puppy',visitors:99}, mark('tiger'),mark('silver','1'),mark('__proto__')]) {
    assert.equal((await post(body)).status,400);
  }
  assert.equal((await post(mark(),{origin:'https://other.test'})).status,403);
  assert.equal((await post(mark(),{'Content-Type':'text/plain'})).status,415);
  assert.equal((await post({online:'1'.repeat(500)})).status,413);
  assert.deepEqual(await get(),initial);
  const blocked=await worker.fetch(new Request(route,{method:'PUT'}),{});
  assert.equal(blocked.status,405);
});
