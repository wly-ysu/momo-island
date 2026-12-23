'use strict';
// Export the same calibrated animal volumes used by WebGL into indexed GLES meshes.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {source,build,keys,frames}=require('./spec.cjs');
const target=path.join(build,'android','native');
fs.mkdirSync(target,{recursive:true});
const views=fs.readFileSync(path.join(source,'views.js'),'utf8');
const portrait=fs.readFileSync(path.join(source,'portrait.js'),'utf8')
  .replace('return {species,framing,contact,renderer,basic,smooth};','return {species,surface,posedVertex,vertex,fragment};');
const {Animals:A,Views:V}=vm.runInNewContext(views+'\n'+portrait+'\n;({Animals,Views})',{}, {timeout:1500});
if(!A.vertex||!A.fragment||!A.posedVertex)throw Error('Renderer exports changed');
fs.writeFileSync(path.join(target,'animal.vert'),A.vertex.trim());
fs.writeFileSync(path.join(target,'animal.frag'),A.fragment.trim());
const xs=[-6688,0],ys=[-4705,0];
for(let x=27;x<1651;x+=14)xs.push(x);
for(let y=27;y<=921;y+=14)ys.push(y);
xs.push(1672,8360);ys.push(941,5646);
const edge={front:312,turn:238,side:221,far:91,rear:238,belly:81,over:242,vertical:65};
let defs=[];
for(const [k,key] of keys.entries()){
  for(let i=0;i<11;i++){
    const n=i===10?9:i;
    const cam=V.describe(key,n,i===10),a=A.species[key];
    const rig=n?cam:frames[k*10].rig;
    const coord=[];
    for(const y of ys)for(const x of xs) {
      if(i===10) A.posedVertex(cam,key,y,x,coord);
      else if(n) A.posedVertex(cam,key,x,y,coord);
      else A.surface(key,x,y,coord);
    }
    const file=Buffer.alloc(11*xs.length*ys.length);
    for(let m=0;m<coord.length;m+=12){
      const f=m/12*11;
      file.writeUInt16LE(Math.round(coord[m+2]*96),f);
      for(let d=0;d<9;d++){
        const v=coord[m+3+d];
        if(!Number.isFinite(v)||v<0||v>1.0001)throw Error('invalid vertex attribute '+v);
        file[f+2+d]=Math.round(Math.min(1,v)*255);
      }
    }
    const tag=key+(i?'-'+(cam.right?'right-':'')+cam.pose:'');
    fs.writeFileSync(path.join(target,tag+'.bin'),file);
    defs.push({tag,key,k,i,edge:edge[cam.pose],skull:rig.skull,nose:rig.nose,ears:rig.ears,body:rig.trunk,
      paws:rig.paws,tail:rig.tail,belly:rig.belly,eyes:a.eyes,lid:a.lid,pace:a.pace,frame:cam.frame||[836,620,740]});
  }
}
fs.writeFileSync(path.join(target,'rigs.json'),JSON.stringify({xs,ys,defs}));
console.log('Android GLES',defs.length,'meshes',xs.length*ys.length,'vertices each');
