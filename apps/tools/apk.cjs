'use strict';
const fs=require('node:fs'),path=require('node:path');
const {zipSync,unzipSync}=require('fflate');
const {build}=require('./spec.cjs');
const work=path.join(build,'apk'),src=path.join(build,'android');
const entries=unzipSync(fs.readFileSync(path.join(work,'resources.ap_')));
for(const [name,b] of Object.entries(entries))if(name==='resources.arsc')entries[name]=[b,{level:0}];
entries['classes.dex']=fs.readFileSync(path.join(work,'dex','classes.dex'));
let included=0;
for(const f of fs.readdirSync(src,{recursive:true,withFileTypes:true})){
    if(!f.isFile())continue;
    const p=path.join(f.parentPath,f.name),tag=path.relative(src,p).replaceAll('\\','/');
    if(!/^(native|www)\//.test(tag))continue;
    if(!/^[0-9a-z._/-]+$/i.test(tag)||tag.includes('..'))throw Error('unsafe asset '+tag);
    const store=/\.(?:webp|mp3)$/.test(tag);
    entries['assets/'+tag]=[fs.readFileSync(p),{level:store?0:8}];included++;
}
if(included!==139)throw Error('Unexpected file count '+included);
const unsigned=zipSync(entries,{level:6});
fs.writeFileSync(path.join(work,'app.raw.apk'),unsigned);
console.log('APK payload:',included,'assets',unsigned.length,'bytes');
