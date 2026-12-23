'use strict';
// Layer a scoped web-app entry over a verified copy of the previous static release.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {project,build}=require('./spec.cjs');
const prev=path.resolve(process.env.MOMO_STATIC_RELEASE||path.join(project,'build/netlify-base'));
const input=path.join(build,'home'),dir=path.join(build,'static-release');
const list=d=>fs.readdirSync(d,{recursive:true,withFileTypes:true}).filter(f=>f.isFile())
  .map(f=>path.relative(d,path.join(f.parentPath,f.name)).replaceAll('\\','/')).sort();
const read=(d,k)=>fs.readFileSync(path.join(d,k));
const old=list(prev),expected=list(path.join(input,'pet')).map(n=>'pet/'+n);
assert.deepEqual(expected,['home.webmanifest','icon-180.png','icon-192.png','icon-512.png','index.html','island.css','island.js','pet-screen.css','portrait.js','screen.js','sound.js','sw.js','views.js'].map(n=>'pet/'+n).sort());
assert.equal(old.length,82);
assert(old.includes('_headers')&&old.includes('_redirects')&&!old.find(f=>f.startsWith('pet/')));
for(const x of list(input)){
  if(x.startsWith('assets/'))assert(read(input,x).equals(read(prev,x)),'Shared media has changed: '+x);
}
for(const x of expected)if(!x.endsWith('.png')){
  const s=read(input,x).toString('utf8');
  assert(!/chatgpt\.site|\/api\/island|file:\/\/|[A-Z]:\\Users\\|\.netlify\/state/i.test(s),x);
}
assert(read(input,'pet/index.html').toString().includes('../assets/kitty.webp'));
fs.mkdirSync(dir,{recursive:true});
for(const k of [...old,...expected]){
  const out=path.join(dir,k);
  fs.mkdirSync(path.dirname(out),{recursive:true});
  fs.copyFileSync(path.join(old.includes(k)?prev:input,k),out);
}
assert.deepEqual(list(dir),[...old,...expected].sort());
for(const file of old)assert(read(dir,file).equals(read(prev,file)),file);
console.log('Static release verified:',old.length,'prior files byte-identical;',expected.length,'extra files all under /pet/.');
module.exports={dir};
