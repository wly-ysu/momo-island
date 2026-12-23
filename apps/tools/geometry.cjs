'use strict';
// Build-only semantic hit maps. The shipped app receives no inference engine or model.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const zlib=require('node:zlib');
const sharp=require('sharp');
const ort=require('onnxruntime-node');
const {frames,project,shapes}=require('./spec.cjs');
const model=process.env.MOMO_ISNET||path.resolve(project,'build/isnet-general-use.onnx');
const sum=crypto.createHash('sha256').update(fs.readFileSync(model)).digest('hex');
if(sum!=='60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a') throw Error('Unexpected IS-Net build input');
const n=1024, count=n*n;
async function run() {
  fs.mkdirSync(shapes,{recursive:true});
  const net=await ort.InferenceSession.create(model,{executionProviders:['cpu'],intraOpNumThreads:6,interOpNumThreads:1,graphOptimizationLevel:'all'});
  for(const f of frames) {
    if(fs.existsSync(f.shape)&&!process.argv.includes('--all')) continue;
    const input=await sharp(f.photo).removeAlpha().resize(n,n,{fit:'fill'}).raw().toBuffer();
    const x=new Float32Array(3*count);
    for(let i=0;i<count;i++){
      x[i]=input[3*i]/255-.5;
      x[count+i]=input[3*i+1]/255-.5;
      x[2*count+i]=input[3*i+2]/255-.5;
    }
    const outputs = await net.run({[net.inputNames[0]]:new ort.Tensor('float32',x,[1,3,n,n])},[net.outputNames[0]]);
    const y=outputs[net.outputNames[0]].data;
    if(y.length!==count)throw Error('Unexpected map shape');
    let hi=0,lo=1;
    for (let i=0;i<count;i++){hi=Math.max(hi,y[i]);lo=Math.min(lo,y[i]);}
    const hits=Buffer.alloc(count);
    let solid=0;
    for (let i=0;i<count;i++) {
      const v=(y[i]-lo)/(hi-lo);
      hits[i]=v<.015?0:v>.985?255:Math.round(v*255);
      if(hits[i]>127)solid++;
    }
    if(solid<count*.04||solid>count*.75)throw Error('Unreliable geometry '+f.tag);
    const header=Buffer.alloc(40);
    header.write('HIT1');header.writeUInt32LE(n,4);
    crypto.createHash('sha256').update(fs.readFileSync(f.photo)).digest().copy(header,8);
    const bytes=zlib.deflateSync(hits,{level:9});
    fs.writeFileSync(f.shape,Buffer.concat([header,bytes]));
    console.log(f.tag, (100*solid/count).toFixed(1)+'%',bytes.length);
  }
  await net.release();
}
run().catch(e=>{console.error(e);process.exitCode=1;});
