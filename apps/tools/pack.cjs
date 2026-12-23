'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),crypto=require('node:crypto');
const sharp=require('sharp');
const {keys,frames,source,build}=require('./spec.cjs');
const asset=file=>path.join(source,'assets',file);
const out=(file,data)=>fs.writeFileSync(path.join(build,file),data);
const W=1152,H=648;
const rcs=[];
const data=(id,file,bytes)=>{out(file,bytes);rcs.push(id+' RCDATA "'+file+'"');};
const vec=(numbers)=>'{'+numbers.map(v=>typeof v==='number'?Number(v).toFixed(4)+'f':v).join(',')+'}';
const list=arrays=>vec(arrays.map(vec));
// Precompute the non-empty bounds. Runtime picking and drawing use the same coverage.
function bounds(grid,n){
  const cols=new Uint32Array(n),rows=new Uint32Array(n);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(grid[y*n+x]>75){cols[x]++;rows[y]++;}
  const range=a=>[a.findIndex(v=>v>5),a.findLastIndex(v=>v>5)+1];
  const [l,r]=range(cols),[t,b]=range(rows);
  if(l<0||t<0||r<=l||b<=t)throw Error('Empty bounds');
  return [1672*l/n,941*t/n,1672*r/n,941*b/n];
}
// Calibrated hit-test fences reject adjacent folds in the knit throw.
// Coordinates follow the 1152 x 648 texture plane, independently of desktop scale.
function calibrate(hits,id,n){
  const fences={
    13:{left:[[0,0],[300,220],[353,277],[376,280],[384,282],[391,285],[401,301],[461,334],[525,370]],},
    17:{right:[[0,858],[144,840],[182,821],[214,849],[251,878],[335,925],[445,1080]]},
    19:{top:[[0,0],[668,186],[721,234],[754,231],[789,242],[843,281],[868,273],[882,275],[893,281],[899,291],[900,301],[897,310],[890,319],[885,329],[884,338],[894,345],[915,345],[941,345],[970,350],[995,356],[1022,364],[1043,376],[1064,386],[1086,404],[1101,427],[1107,448],[1107.5,482],[1132,530]],
        bottom:[[0,600],[870,490],[913,469],[956,471],[1045,486],[1072,483],[1095,474],[1105,460],[1120,449]]},
    23:{left:[[0,215],[322,253],[344,282],[353,271],[367,267],[381,264],[392,268],[399,278],[410,307],[465,394],[590,460]]},
    25:{left:[[0,100],[408,96],[437,72],[459,64],[472,66],[503,83],[543,109],[630,277]]},
    40:{top:[[0,0],[680,136],[754,231],[808,248],[848,264],[912,306],[943,350],[996,412]]},
    42:{top:[[0,0],[620,219],[702,253],[751,257],[795,271],[849,305],[891,361],[926,366],[948,386],[962,420],[992,496]]},
    43:{left:[[0,0],[334,228],[362,278],[389,280],[400,292],[438,330],[478,359],[522,366]]},
  }[id];
  if(!fences)return;
  const pos=(line,p)=>{
    let k=1;while(k<line.length-1 && line[k][0]<p)k++;
    const [a,b]=line[k-1],[c,d]=line[k];
    return b+Math.max(0,Math.min(1,(p-a)/(c-a)))*(d-b);
  };
  for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
    const i=y*n+x;if(hits[i]===0)continue;
    const u=x*W/n,v=y*H/n;
    let dist=100;
    if(fences.top)dist=Math.min(dist,v-pos(fences.top,u));
    if(fences.bottom)dist=Math.min(dist,pos(fences.bottom,u)-v);
    if(fences.left)dist=Math.min(dist,u-pos(fences.left,v));
    if(fences.right)dist=Math.min(dist,pos(fences.right,v)-u);
    const feather=id===19&&u>901?9:3;
    hits[i]=Math.min(hits[i],Math.max(0,Math.round(128+126*dist/feather)));
  }
}
async function icons(){
  // Use the original island paw mark at native shell icon sizes.
  const paw=fs.readFileSync(asset('mark.svg'),'utf8').replace(/^.*?<g/s,'<g').replace('</svg>','').replace('#522f1e','#fff9eb');
  const iconSvg='<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 64 64"><defs><linearGradient id="m" x1=".2" x2=".82" y2="1"><stop stop-color="#ffa453"/><stop stop-color="#ea622d" offset="1"/></linearGradient></defs><rect x="1" y="1" width="62" height="62" rx="17" fill="url(#m)"/><g transform="translate(7 7) scale(.78)">'+paw+'</g></svg>';
  const sizes=[16,20,24,32,40,48,64,96,128,256];
  const entries=Buffer.alloc(6+16*sizes.length); entries.writeUInt16LE(1,2);entries.writeUInt16LE(sizes.length,4);
  const chunks=[entries];let offset=entries.length;
  for (const [idx,s] of sizes.entries()) {
    const px=sharp(Buffer.from(iconSvg)).resize(s,s).ensureAlpha();
    let bytes;
    if(s<=48) {
      const rgba=await px.raw().toBuffer();
      bytes=Buffer.alloc(40+s*s*4+4*Math.ceil(s/32)*s);
      bytes.writeUInt32LE(40);bytes.writeUInt32LE(s,4);bytes.writeUInt32LE(2*s,8);bytes.writeUInt16LE(1,12);bytes.writeUInt16LE(32,14);
      bytes.writeUInt32LE(s*s*4,20);
      for(let i=0;i<s*s;i++){
        const j=40+4*((s-1-Math.floor(i/s))*s+i%s);
        bytes[j]=rgba[i*4+2];bytes[j+1]=rgba[i*4+1];bytes[j+2]=rgba[i*4];bytes[j+3]=rgba[i*4+3];
        if(bytes[j+3]===0)bytes[40+4*s*s+(s-1-Math.floor(i/s))*4*Math.ceil(s/32)+Math.floor((i%s)/8)]|=128>>((i%s)%8);
      }
    } else bytes=await px.png().toBuffer();
    const pos=6+idx*16;entries[pos]=entries[pos+1]=s&255;
    entries.writeUInt16LE(1,pos+4);entries.writeUInt16LE(32,pos+6);entries.writeUInt32LE(bytes.length,pos+8);entries.writeUInt32LE(offset,pos+12);
    chunks.push(bytes);offset+=bytes.length;
  }
  out('paw.ico',Buffer.concat(chunks));
}
async function pack() {
  fs.mkdirSync(build,{recursive:true});
  await icons();
  const rigs=[];
  const jpeg=f=>sharp(f).resize(W,H,{fit:'fill'}).removeAlpha().jpeg({quality:90,chromaSubsampling:'4:4:4'}).toBuffer();
  for(const {tag,id,shape,photo,breed,rig:r} of frames) {
    const geo=fs.readFileSync(shape),n=geo.readUInt32LE(4);
    if(geo.toString('ascii',0,4)!=='HIT1'||!geo.subarray(8,40).equals(crypto.createHash('sha256').update(fs.readFileSync(photo)).digest()))throw Error(tag+' needs geometry update');
    const hits=zlib.inflateSync(geo.subarray(40));if(hits.length!==n*n)throw Error(tag+' truncated');
    calibrate(hits,id,n);
    const box=bounds(hits,n);
    const a=await sharp(hits,{raw:{width:n,height:n,channels:1}}).resize(W,H,{fit:'fill'}).greyscale().raw().toBuffer();
    for(let i=0;i<a.length;i++){
      const t=Math.min(1,Math.max(0,(a[i]-16)/212));
      a[i]=Math.round(255*t*t*(3-2*t));
    }
    data(1000+id,'tex'+id+'.jpg',await jpeg(photo));
    data(1100+id,'hits'+id+'.png',await sharp(a,{raw:{width:W,height:H,channels:1}}).greyscale().png({compressionLevel:9}).toBuffer());
    rigs.push('{'+[vec(r.skull.slice(0,4)),vec(r.nose),list([breed.eyes.slice(0,2),breed.eyes.slice(2,4)]),vec(breed.lid),
      list(r.ears),list(r.trunk),list(r.paws),vec(r.belly||[0,0,1,1]),list(r.tail),vec(box)].join(',')+'}');
  }
  const {MPEGDecoder}=await import('mpg123-decoder');
  for (const [k,key] of keys.entries()) {
    data(1200+k,'eyes'+k+'.jpg',await jpeg(asset(key+'-closed.webp')));
    const decoder=new MPEGDecoder({enableGapless:true});await decoder.ready;
    const decoded=decoder.decode(fs.readFileSync(asset(key+'.mp3')));
    const {samplesDecoded:N,sampleRate,channelData}=decoded;
    if(N<sampleRate*.35 || decoded.errors?.length) throw Error('Cannot decode '+key+' '+JSON.stringify(decoded.errors));
    const mono=new Float32Array(N);
    for(const samples of channelData)for(let i=0;i<N;i++)mono[i]+=samples[i]/channelData.length;
    const rms=Math.sqrt(mono.reduce((s,v)=>s+v*v,0)/N),peak=mono.reduce((m,v)=>Math.max(Math.abs(v),m),0);
    const mult=Math.min(.95/peak,.145/rms);
    const pcm=Buffer.alloc(N*2+4);pcm.writeUInt32LE(sampleRate);
    for(let i=0;i<N;i++)pcm.writeInt16LE(Math.round(32767*mult*mono[i]*Math.min(1,i/(.012*sampleRate),(N-1-i)/(.012*sampleRate))),4+i*2);
    data(1300+k,'voice'+k+'.pcm',pcm);
    console.log(key, sampleRate+' Hz', (N/sampleRate).toFixed(2)+' s', 'rms',rms.toFixed(3));decoder.free();
  }
  out('rigs.inc','// Generated from local photo calibration. Do not edit.\nstatic const Rig rigs[50]={\n'+rigs.join(',\n')+'\n};\n');
  out('data.rc',rcs.join('\n')+'\n');
  console.log('packed',rcs.length,'local resources');
}
pack().catch(e=>{console.error(e);process.exitCode=1;});
