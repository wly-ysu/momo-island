'use strict';
const fs=require('node:fs'),path=require('node:path');
const {zipSync,unzipSync}=require('fflate');
const root=path.resolve(__dirname,'../build/home');
const files={};
for(const file of fs.readdirSync(root,{recursive:true,withFileTypes:true})){
  if(!file.isFile())continue;
  const full=path.join(file.parentPath,file.name),p=path.relative(root,full).replaceAll('\\','/');
  if(!/^(pet|assets)\/[\w.-]+\.(webp|svg|mp3|png|js|css|html|webmanifest)$/.test(p))throw Error(p);
  files[p]=fs.readFileSync(full);
}
if(!files['pet/index.html']||!files['pet/sw.js']||!files['assets/kitty.webp'])throw Error('Run npm run wall first');
files['index.html']=Buffer.from('<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=/pet/"><a href="/pet/">摸摸岛</a>');
const zip=zipSync(files,{level:6});
for(const [n,b] of Object.entries(unzipSync(zip)))if(!files[n].equals(b))throw Error(n);
fs.writeFileSync(path.resolve(__dirname,'../out/MomoIsland-Web-1.1.0.zip'),zip);
console.log(Object.keys(files).length,'web files');
