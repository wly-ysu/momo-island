// Portrait coordinates match the photographs (1672 × 941). The head, chest,
// ear hinges, muzzle and forepaws have their own volumes and movement weights.
const Animals = (() => {
  const species = {
    kitty: {
      name:'橘子', breed:'橘白猫', voice:'呼噜呼噜…', speed:1, pace:2.05,
      skull:[830,397,198,162], nose:[835,468], feet:[734,898,693],
      eyes:[763,391,900,390], lid:[32,26,.17,7], body:[1062,538,233,140]
    },
    ragdoll: {
      name:'糯米', breed:'布偶猫', voice:'呼噜呼噜…', speed:1.02, pace:1.85,
      skull:[832,396,226,184], nose:[836,452], feet:[738,897,693],
      eyes:[764,381,900,379], lid:[33,29,.22,10], body:[1072,520,260,154]
    },
    puppy: {
      name:'布丁', breed:'金毛犬', voice:'哈哧哈哧…', speed:.95, pace:3.3,
      skull:[836,378,215,211], nose:[844,454], feet:[727,951,741],
      eyes:[758,346,916,341], lid:[26,25,0,14], body:[1070,550,265,133]
    },
    silver: {
      name:'芋圆', breed:'英短蓝猫', voice:'呼噜呼噜…', speed:.95, pace:2.18,
      skull:[832,395,211,178], nose:[836,450], feet:[731,904,695],
      eyes:[762,380,904,379], lid:[33,28,.21,9], body:[1082,549,250,143]
    },
    bunny: {
      name:'栗子', breed:'垂耳兔', voice:'咕噜咕噜…', speed:1.12, pace:3.7,
      skull:[842,387,192,188], nose:[843,471], feet:[732,914,696],
      eyes:[754,360,929,359], lid:[22,30,.25,21], body:[1100,520,248,168]
    }
  };

  const W = 1672, H = 941;
  const mix = (a,b,q) => a+(b-a)*q;
  function smooth(a,b,value) {
    const x = Math.max(0,Math.min(1,(value-a)/(b-a)));
    return x*x*(3-2*x);
  }
  function radius(x,y,cx,cy,rx,ry) {
    return Math.hypot((x-cx)/rx,(y-cy)/ry);
  }
  function ears(key,x,y) {
    const dx = Math.abs(x - (key==='bunny'?840:826));
    if (key==='puppy') return radius(dx,y,209,377,79,153);
    if (key==='bunny') return radius(dx,y,209+.38*(y-450),459,77,196);
    return radius(dx,y,135-.34*(y-269),264,67,103);
  }
  function contact(key,x,y,camera,pad=0) {
    if (camera?.index) return Views.hit(camera,x,y,pad);
    const a = species[key];
    if (ears(key,x,y) < 1.07) return 'ear';
    if (radius(x,y,...a.skull) < 1.07) return y>a.nose[1]+24?'chin':'face';
    if (a.feet.slice(0,2).some(px=>radius(x,y,px,a.feet[2],111,75)<1.04)) return 'paw';
    if (radius(x,y,...a.body) < 1.03 || radius(x,y,840,570,260,157)<1.02) return 'back';
    return null;
  }

  // Calibrated pinhole framing. Keep the paws above the controls and both ears in view.
  function framing(key,width,height,camera=Views.describe(key,0)) {
    const a = species[key];
    const compact = width<=830 && height>550;
    const base = key==='bunny'?665:key==='puppy'?610:501;
    if(camera.vertical) {
      const [center,span,feet]=camera.frame;
      const topMargin=Math.min(height*.11,93);
      const controls=compact?Math.min(height*.32,194):Math.min(height*.25,166);
      const zoom=Math.min(width/(span+40),(height-topMargin-controls)/(feet-68));
      const w=width/zoom,h=height/zoom;
      const centerY=(feet+68)*.5+(controls-topMargin)*.5/zoom;
      return {left:center-w*.5,top:centerY-h*.5,width:w,height:h,zoom};
    }
    if(camera.index!==0) {
      const [center,span,feet]=camera.frame;
      // Back away just enough to expose the tail tip and forepaws, even in portrait.
      const zoom=Math.min(width/span, height/(camera.index===9?775:923));
      const w=width/zoom,h=height/zoom;
      const reserve=compact?Math.min(.36,184/height):height<=550?.22:.169;
      const midY=Math.max(camera.index===9?521:452,feet-h*(.5-reserve),compact?465+h*.064:0);
      const x=width/span < height/900 ? center : mix(center,836,smooth(span,1630,w));
      return {left:x-w/2,top:midY-h*.5,width:w,height:h,zoom};
    }
    const heightRatio = compact ? .98 : (key==='puppy'?1.0:1.055);
    const zoom = Math.min(heightRatio*height/H, width/base);
    const sizeX = width/zoom, sizeY = height/zoom;
    const midY = compact ? Math.max(476, a.feet[2]+46-sizeY*.237,700-sizeY*(.5-164/height)) : key==='puppy'?519:482;
    return { left:W*.5-sizeX*.5, top:midY-sizeY*.5, width:sizeX, height:sizeY, zoom };
  }

  function surface(key,x,y,data) {
    const a = species[key];
    const [cx,cy,rx,ry] = a.skull;
    const face = radius(x,y,cx,cy,rx,ry);
    const ear = ears(key,x,y);
    const muzzle = radius(x,y,...a.nose,88,76);
    const body = radius(x,y,...a.body);
    const chest = radius(x,y,cx,576,245,141);
    const paw = radius(x,y,x<cx?a.feet[0]:a.feet[1],a.feet[2],92,75);
    const falloff = r => smooth(1.48,.87,r);
    const dome = r => Math.sqrt(Math.max(0,1-r*r*.79));
    const headWeight = Math.max(falloff(face),falloff(ear));
    const earWeight = falloff(ear) * (key==='puppy'?smooth(220,520,y):
      key==='bunny'?smooth(290,560,y):smooth(319,187,y));
    const thorax = Math.max(falloff(chest),falloff(body))*(1-headWeight);
    const pawWeight = smooth(1.3,.37,paw);
    const snout = smooth(1.07,.08,muzzle);
    let z = mix(42*dome(body)+53*dome(chest),146*dome(face)+56*snout,headWeight);
    z += 126*dome(paw);
    data.push(x,y,z, headWeight,earWeight,thorax,pawWeight, snout, falloff(face),0,0,Math.max(headWeight,thorax,pawWeight));
  }

  // Measure the projected skeleton in bind pose. WebGL and pointer picking
  // share these exact joint locations, including when looking from the right.
  function posedVertex(camera,key,x,y,data) {
    const q=Views.sample(camera,x,y);
    const fall=r=>smooth(1.46,.89,r);
    const dome=r=>Math.sqrt(Math.max(0,1-.79*r*r));
    const skull=Math.max(fall(q.face),fall(q.ear));
    const toe=smooth(1.48,.56,q.paw);
    const length=q.t, tail=smooth(2.3,.98,q.tail);
    const chest=fall(q.back)*(1-skull)*(1-toe)*(1-tail);
    const low=key==='puppy'||key==='bunny';
    const ear=fall(q.ear)*smooth(.1,1,low?
      (y-camera.skull[1]+57)/137:(camera.skull[1]-y)/138);
    const tip=smooth(1.04,.1,radius(x,y,...camera.nose,68,53));
    const bodyZ=113*dome(q.back);
    const faceZ=116*dome(q.face)+41*tip;
    const z=mix(mix(bodyZ,faceZ,skull)+35*toe,58*dome(q.tail),tail);
    const cover=smooth(1.38,.99,Math.min(q.face,q.ear*.89,q.back,q.paw*.91,q.tail*.72));
    data.push(x,y,z,skull,ear,chest,toe,tip,fall(q.face),tail,length,cover);
  }

  const vertex = `
    precision highp float;
    attribute vec3 point;
    attribute vec4 skin;
    attribute vec2 features;
    attribute vec3 coat;
    uniform vec4 mode;
    uniform vec4 movement;
    uniform vec3 touch;
    varying float subject;
    uniform vec4 view;
    uniform vec3 angles;
    uniform vec3 shift;
    uniform vec4 muscles;
    uniform vec3 traits;
    uniform vec2 pivot;
    uniform vec2 muzzle;
    varying vec2 photo;
    varying float light;
    mat2 turn(float a) {
      float s=sin(a), c=cos(a);
      return mat2(c,s,-s,c);
    }
    void main(){
      photo=point.xy;
      subject=coat.z;
      float side=sign(point.x-pivot.x);
      float ear=side<0.0?muscles.y:muscles.z;
      float breath=muscles.x;
      // Local joint transforms are evaluated in object space, then projected.
      vec3 rest=vec3(point.xy-pivot,point.z-35.);
      const float lens=2250.;
      rest.xy *= 1.-rest.z/lens;
      vec3 p=rest;
      vec2 hinge=vec2(side*mix(138.,95.,mode.y),traits.x-pivot.y);
      p.xy = hinge + turn(ear * side * skin.y) * (p.xy-hinge);
      p.z += skin.y*ear*42.;
      p.xz=turn(angles.y)*p.xz;
      p.yz=turn(angles.x)*p.yz;
      p.xy=turn(angles.z)*p.xy;
      p += shift;
      p=mix(rest,p,skin.x);
      p.y-=breath*(6.8*skin.z+2.5*skin.x);
      p.x+=breath*skin.z*side*2.7;
      p.z+=breath*skin.z*12.;
      // The rib cage arches around the spine. The feet stay on the cushion.
      float arch=movement.z*skin.z;
      p.y-=arch*12.;
      p.z+=arch*31.;
      p.x+=arch*4.*sin((point.x-836.)*.008);
      // A travelling rotation down the joint chain keeps the root planted.
      float t=coat.y;
      float swing=movement.y*coat.x*t*(.38+.62*t);
      float wave=movement.x-2.25*t;
      p.y+=swing*sin(wave);
      p.x+=swing*.31*cos(wave);
      p.z+=swing*.74*cos(wave);
      // A finger's pressure depresses the coat along the surface normal.
      float fur=1.-smoothstep(2.,83.,length(point.xy-touch.xy));
      p.y+=4.5*fur*touch.z;
      p.z-=12.*fur*touch.z;
      p.y+=muscles.w*features.x;
      float chin=1.-smoothstep(0.,88.,length(point.xy-muzzle-vec2(0.,97.)));
      p.y+=traits.y*chin;
      p.y+=traits.z*skin.w*side;
      p.z+=traits.z*skin.w*side*.72;
      vec2 screen=p.xy/(1.-p.z/lens)+pivot;
      // Small continuous camera arc between the discrete photographic views.
      float amount=movement.w;
      vec2 orbit=turn(amount)*vec2(screen.x-836.,p.z+145.);
      float d=orbit.y-p.z-145.;
      vec2 projected=vec2(orbit.x,screen.y-517.)/(1.-d/lens)+vec2(836.,517.);
      screen=mix(screen,projected,subject);
      vec2 ndc=(screen-view.xy)/view.zw*2.-1.;
      gl_Position=vec4(ndc.x,-ndc.y,-p.z/800.,1.);
      light=1.+features.y*(angles.y*.15+angles.x*.085)+skin.z*breath*.012;
    }`;

  const fragment = `
    precision highp float;
    varying vec2 photo;
    varying float light;
    uniform sampler2D awake;
    uniform sampler2D tall;
    uniform vec4 mode;
    varying float subject;
    uniform sampler2D resting;
    uniform vec4 eyes;
    uniform vec4 lids;
    uniform vec3 touch;
    uniform vec2 gaze;
    uniform float blink;
    uniform vec2 size;
    uniform vec4 view;
    // Project the out-of-focus periphery onto the viewport without repeating
    // any background. The animal stays in the undistorted center of the lens.
    float lens(float px,float extent,float near,float far,float start,float span){
      float lo=max(-start,0.);
      float hi=max(start+span-extent,0.);
      if(px<near && lo>0.){
        float d=near-px;
        return near-d/(1.+d*lo/(near*(near+lo)));
      }
      if(px>extent-far && hi>0.){
        float d=px-extent+far;
        return extent-far+d/(1.+d*hi/(far*(far+hi)));
      }
      return px;
    }
    void main(){
      float start=view.x;
      float ex=mode.x;
      float ey=mix(144.,mode.z>.5?66.:106.,mode.y);
      vec2 uv=vec2(lens(photo.x,size.x,ex,ex,start,view.z),
                   lens(photo.y,size.y,ey,ey,view.y,view.w))/size;
      bool left=photo.x<(eyes.x+eyes.z)*.5;
      vec2 local=photo-(left?eyes.xy:eyes.zw);
      // Rotate the visible iris on a convex eye. Keep the eyelid and the
      // corners of the socket fixed to the skull as the gaze changes.
      vec2 iris=local/(lids.xy*vec2(.88,.81));
      float radius2=dot(iris,iris);
      if(mode.y<.5 && radius2<1. && blink<.98){
        vec3 eye=vec3(iris,sqrt(max(0.,1.-radius2)));
        vec2 s=sin(gaze), c=cos(gaze);
        vec2 target=eye.xy*c-eye.z*s;
        float edge=1.-smoothstep(.25,1.,radius2);
        uv+=(target-iris)*lids.xy*edge/size;
      }
      vec3 rgb=texture2D(awake,uv).rgb;
      if(mode.z>.5 && mode.w>.5) {
        // Portrait framing has its own empty knit plate to extend the scene
        // beyond the optical frame on narrow phones and wide tablets.
        vec2 edge=min(photo,size-photo);
        float fade=min(smoothstep(0.,76.,edge.x),smoothstep(0.,88.,edge.y));
        float width=max(1490.,view.z);
        float height=max(2550.,view.w);
        vec2 tex=(photo-.5*size)/vec2(width,height)+.5;
        vec3 blanket=texture2D(tall,tex).rgb;
        rgb=mix(blanket,texture2D(awake,photo/size).rgb,fade);
      } else if(mode.w>.5 && view.w>1100.) {
        float bleed=smoothstep(0.,1.,(view.w-1100.)/440.);
        float mask=(1.-smoothstep(8.,136.,photo.y))+smoothstep(827.,940.,photo.y);
        float y=lens(photo.y+1068.,2968.,985.,873.,view.y+1068.,view.w);
        vec2 st=vec2(uv.x,y/2968.);
        vec3 extra=texture2D(tall,st).rgb;
        rgb=mix(rgb,extra,bleed*mask);
      }
      if(mode.y<.5 && blink>.001){
        // Two curved eyelid surfaces meet at the photographed lash line.
        float r=length(local/(lids.xy+vec2(40.,32.)));
        if(r<1.19){
          float crease=lids.w+local.x*lids.z*(left?1.:-1.);
          float open=1.-blink;
          float arc=sqrt(max(.0,1.-pow(abs(local.x)/(lids.x*1.21),2.)));
          float y=local.y-crease;
          float top=-open*(lids.y+lids.w)*(arc+.15);
          float bottom=open*(lids.y-lids.w+3.)*(arc+.12);
          float edge=max(top-y,y-bottom);
          float weight=smoothstep(-1.8,1.3,edge);
          float cover=(1.-smoothstep(.64,1.16,r))*smoothstep(.0,.42,blink);
          float slide=y<0.?top:bottom;
          vec2 at=photo-vec2(0.,slide*(1.-smoothstep(.31,1.02,r)));
          vec3 fur=texture2D(resting,at/size).rgb;
          rgb=mix(rgb,fur,cover*max(weight,smoothstep(.94,1.,blink)));
        }
      }
      // A hand casts a faint soft shadow and catches grazing light in the coat.
      vec2 offset=photo-touch.xy;
      float shadow=1.-smoothstep(0.,95.,length(offset-vec2(11.,17.)));
      float sheen=1.-smoothstep(0.,58.,length(offset+vec2(12.,6.)));
      rgb*=light+touch.z*(.058*sheen-.085*shadow);
      gl_FragColor=vec4(rgb,1.);
    }`;

  function program(gl) {
    const result = gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const stage = gl.createShader(type);
      gl.shaderSource(stage,source);
      gl.compileShader(stage);
      if (!gl.getShaderParameter(stage,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(stage));
      gl.attachShader(result,stage);
      gl.deleteShader(stage);
    }
    gl.linkProgram(result);
    if (!gl.getProgramParameter(result,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result));
    gl.useProgram(result);
    return result;
  }

  function renderer(canvas) {
    const gl = canvas.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'});
    if (!gl) return null;
    const job = program(gl);
    const uniform = name => gl.getUniformLocation(job,name);
    const slots = Object.fromEntries(['angles','shift','muscles','traits','blink','touch','view',
      'eyes','lids','pivot','muzzle','gaze','mode','movement','size'].map(name=>[name,uniform(name)]));
    const points = gl.createBuffer();
    const cells = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,points);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,cells);
    for (const [name,count,offset] of [['point',3,0],['skin',4,3],['features',2,7],['coat',3,9]]) {
      const index=gl.getAttribLocation(job,name);
      gl.enableVertexAttribArray(index);
      gl.vertexAttribPointer(index,count,gl.FLOAT,false,12*4,offset*4);
    }
    const textures = Array.from({length:3},()=>gl.createTexture());
    const sources=[];
    function upload(i,image) {
      if (sources[i]===image) return;
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,textures[i]);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      if(image) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
      else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array(3));
      sources[i]=image;
    }
    ['awake','resting','tall'].forEach((name,i)=>{
      gl.uniform1i(uniform(name),i);
      upload(i,null);
    });

    const xs = [-W*4,0], ys=[-H*5,0];
    for(let x=34;x<=1649;x+=8) xs.push(x);
    for(let y=28;y<=921;y+=8) ys.push(y);
    xs.push(W,W*5); ys.push(H,H*6);
    const faces=[];
    for(let j=1;j<ys.length;j++) for(let i=1;i<xs.length;i++){
      const n=j*xs.length+i, m=n-xs.length;
      faces.push(m-1,m,n,m-1,n,n-1);
    }
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(faces),gl.STATIC_DRAW);
    const count=faces.length;
    const meshes=new Map();
    let lastKey;
    function bake(key,camera){
      if(lastKey!==key) { meshes.clear(); lastKey=key; }
      if(!meshes.has(camera.index+camera.pose)){
        const data=[];
        for(const y of ys) for(const x of xs) {
          if(camera.vertical) posedVertex(camera,key,y,x,data);
          else if(camera.index) posedVertex(camera,key,x,y,data);
          else surface(key,x,y,data);
        }
        meshes.set(camera.index+camera.pose,new Float32Array(data));
      }
      return meshes.get(camera.index+camera.pose);
    }
    function set(key, photos, camera, tall) {
      const a = species[key];
      const [cx,cy]=camera.skull||a.skull;
      gl.uniform4fv(slots.eyes,a.eyes);
      gl.uniform4fv(slots.lids,a.lid);
      gl.uniform2f(slots.pivot,cx,cy+(camera.index===9?10:45));
      gl.uniform2fv(slots.muzzle,camera.nose||a.nose);
      const edge={front:312,turn:238,side:221,far:91,rear:238,belly:81,over:242,vertical:65};
      gl.uniform4f(slots.mode,edge[camera.pose],+!!camera.index,+camera.vertical,+!!tall);
      gl.uniform2f(slots.size,camera.vertical?H:W,camera.vertical?W:H);
      gl.bufferData(gl.ARRAY_BUFFER,bake(key,camera),gl.STATIC_DRAW);
      upload(0,photos[0]);
      if(photos[1]) upload(1,photos[1]);
      if(tall) upload(2,tall);
    }
    function draw(view,pose) {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform4f(slots.view,view.left,view.top,view.width,view.height);
      gl.uniform3fv(slots.angles,pose.angles);
      gl.uniform3fv(slots.shift,pose.shift);
      gl.uniform4fv(slots.muscles,pose.muscles);
      gl.uniform3fv(slots.traits,pose.traits);
      gl.uniform1f(slots.blink,pose.blink);
      gl.uniform3fv(slots.touch,pose.touch);
      gl.uniform2fv(slots.gaze,pose.gaze);
      gl.uniform4fv(slots.movement,pose.movement);
      gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_SHORT,0);
    }
    return {set,draw};
  }

  // Software implementation of the camera and joints for browsers without
  // WebGL. Project the same bind-pose vertices at a lower sampling density.
  // Interpolating projected offsets across each cell needs only a single
  // draw call and avoids hairline seams between Canvas triangle clips.
  function softwareSurface(key,photos,camera) {
    const width=camera.vertical?941:1672, height=camera.vertical?1672:941;
    const a=species[key], skull=camera.skull||a.skull, nose=camera.nose||a.nose;
    const cx=skull[0],cy=skull[1]+(camera.index===9?10:45);
    const out=document.createElement('canvas');
    const scale=.76, cell=10;
    const w=out.width=Math.round(width*scale/cell)*cell;
    const h=out.height=Math.round(height*scale/cell)*cell;
    const sw=w/width,sh=h/height;
    const target=out.getContext('2d',{alpha:false,willReadFrequently:true});
    target.drawImage(photos[0],0,0,w,h);
    const frame=target.getImageData(0,0,w,h);
    const pixels=new Uint32Array(frame.data.buffer), base=pixels.slice();
    const eyeIndices=[],eyeAlpha=[];
    let closed,blinkLevel=-1;
    if(!camera.index) {
      target.drawImage(photos[1],0,0,w,h);
      closed=target.getImageData(0,0,w,h).data;
      for(let i=0;i<4;i+=2){
        const ex=a.eyes[i],ey=a.eyes[i+1];
        for(let y=Math.floor((ey-60)*sh);y<(ey+60)*sh;y++){
          for(let x=Math.floor((ex-85)*sw);x<(ex+85)*sw;x++){
            const d=radius(x/sw,y/sh,ex,ey,a.lid[0]+44,a.lid[1]+29);
            if(d>=1) continue;
            eyeIndices.push(4*(y*w+x));
            eyeAlpha.push(smooth(1,.62,d));
          }
        }
      }
    }
    const rest=base.slice(), channels=new Uint8ClampedArray(rest.buffer);
    const original=new Uint8ClampedArray(base.buffer);
    const cols=w/cell+1,rows=h/cell+1;
    const data=[];
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
      const x=i*cell/sw,y=j*cell/sh;
      if(camera.index) posedVertex(camera,key,x,y,data);
      else surface(key,x,y,data);
    }
    const points=new Float32Array(data);
    const mx=new Float32Array(cols*rows),my=new Float32Array(cols*rows);
    function joints(pose) {
      const [pitch,yaw,roll]=pose.angles;
      const [breath,left,right,sniff]=pose.muscles;
      const [hinge,tongue,knead]=pose.traits;
      const [phase,amplitude,arch,orbit]=pose.movement;
      const [tx,ty,tz]=pose.shift;
      const co=Math.cos(orbit),so=Math.sin(orbit);
      const cp=Math.cos(pitch),sp=Math.sin(pitch),cyaw=Math.cos(yaw),syaw=Math.sin(yaw);
      const cr=Math.cos(roll),sr=Math.sin(roll);
      const lens=2250;
      for(let n=0,i=0;n<mx.length;n++,i+=12) {
        const head=points[i+3],ear=points[i+4],chest=points[i+5],paw=points[i+6];
        const tail=points[i+9],t=points[i+10],cover=points[i+11];
        if(!(head||chest||tail||paw||cover)) continue;
        const u=points[i],v=points[i+1],side=u<cx?-1:1;
        const z0=points[i+2]-35,x0=(u-cx)*(1-z0/lens),y0=(v-cy)*(1-z0/lens);
        let x=x0,y=y0,z=z0;
        if(head){
          if(ear){
            const turn=(side<0?left:right)*ear;
            const dx=x-side*(camera.index?95:138),dy=y-hinge+cy;
            x-=turn*side*dy; y+=turn*side*dx; z+=turn*42;
          }
          const ax=x*cyaw-z*syaw,az=x*syaw+z*cyaw;
          const by=y*cp-az*sp,bz=y*sp+az*cp;
          x=mix(x0,ax*cr-by*sr+tx,head);
          y=mix(y0,ax*sr+by*cr+ty,head);
          z=mix(z0,bz+tz,head);
        }
        x+=breath*chest*side*2.7+arch*chest*4*Math.sin((u-836)*.008);
        y-=breath*(6.8*chest+2.5*head)+arch*chest*12;
        z+=breath*chest*12+arch*chest*31;
        if(tail) {
          const sway=amplitude*tail*t*(.38+.62*t),wave=phase-2.25*t;
          x+=sway*.31*Math.cos(wave);y+=sway*Math.sin(wave);z+=sway*.74*Math.cos(wave);
        }
        y+=sniff*points[i+7]+knead*paw*side;
        if(tongue) y+=tongue*smooth(88,0,Math.hypot(u-nose[0],v-nose[1]-97));
        z+=knead*paw*side*.72;
        let px=x/(1-z/lens)+cx,py=y/(1-z/lens)+cy;
        if(orbit && cover) {
          const dx=px-836,depth=z+145;
          const projection=1-((dx*so+depth*co)-depth)/lens;
          px=mix(px,836+(dx*co-depth*so)/projection,cover);
          py=mix(py,517+(py-517)/projection,cover);
        }
        mx[n]=(u-px)*sw;
        my[n]=(v-py)*sh;
      }
    }
    function paint(pose,blink) {
      if(closed && blinkLevel!==blink) {
        for(let i=0;i<eyeIndices.length;i++){
          const p=eyeIndices[i],alpha=blink*eyeAlpha[i];
          for(let c=p;c<p+3;c++) channels[c]=mix(original[c],closed[c],alpha);
        }
        blinkLevel=blink;
      }
      pixels.set(rest);
      joints(pose);
      for(let j=0;j<rows-1;j++) for(let i=0;i<cols-1;i++) {
        const n=j*cols+i,m=n+cols;
        if(!(mx[n]||my[n]||mx[n+1]||my[n+1]||mx[m]||my[m]||mx[m+1]||my[m+1])) continue;
        for(let line=0;line<cell;line++) {
          const f=line/cell,y=j*cell+line;
          let u=mix(mx[n],mx[m],f),v=mix(my[n],my[m],f);
          const du=(mix(mx[n+1],mx[m+1],f)-u)/cell;
          const dv=(mix(my[n+1],my[m+1],f)-v)/cell;
          const px=i*cell;
          for(let column=0;column<cell;column++,u+=du,v+=dv) {
            const x=px+column;
            const sx=Math.min(w-1.01,Math.max(0,x+u));
            const sy=Math.min(h-1.01,Math.max(0,y+v));
            const X=sx|0,Y=sy|0,src=X+Y*w;
            const a=(sx-X)*16|0,b=(sy-Y)*16|0;
            const tl=(16-a)*(16-b),tr=a*(16-b),bl=(16-a)*b,br=a*b;
            const c0=rest[src],c1=rest[src+1],c2=rest[src+w],c3=rest[src+w+1];
            const rb=(c0&0xff00ff)*tl+(c1&0xff00ff)*tr+(c2&0xff00ff)*bl+(c3&0xff00ff)*br;
            const g=(c0&0xff00)*tl+(c1&0xff00)*tr+(c2&0xff00)*bl+(c3&0xff00)*br;
            pixels[y*w+x]=0xff000000|((rb>>>8)&0xff00ff)|((g>>>8)&0xff00);
          }
        }
      }
      target.putImageData(frame,0,0);
      return out;
    }
    return paint;
  }

  // Software fallback keeps the full set of views and hit tests available.
  function basic(canvas) {
    const ctx=canvas.getContext('2d',{alpha:false});
    let photos, previous, eyes, camera, tall, key, paint;
    function set(name,images,next,extra) {
      key=name;
      photos=images; camera=next; tall=extra;
      eyes=species[key].eyes;
      previous=null;
      // Direct file navigation may not allow pixel reads. In that case
      // retain the basic blink and contact highlight with every angle.
      try { paint=softwareSurface(key,photos,camera); } catch { paint=null; }
    }
    function draw(view,pose) {
      const blink=camera.index?0:Math.round(pose.blink*16)/16;
      const swing=camera.index?Math.round(pose.movement[1]*Math.sin(pose.movement[0]-2.25)):0;
      const bob=Math.round(pose.shift[1]*.45-pose.movement[2]*6);
      const now=performance.now();
      if(previous && previous.view===view && previous.blink===blink) {
        if(paint && now-previous.stamp<36) return;
        if(!paint && previous.bob===bob && previous.swing===swing) return;
      }
      const sx=canvas.width/view.width, sy=canvas.height/view.height;
      const W=camera.vertical?941:1672,H=camera.vertical?1672:941;
      const l=view.left;
      const img=paint?paint(pose,blink):photos[0];
      const edge=camera.index?68:148;
      const xs=[0,edge,W-edge,W],ys=[0,edge,H-edge,H];
      const dx=[Math.min(l,0),xs[1],xs[2],Math.max(W,l+view.width)];
      const dy=[Math.min(view.top,0),ys[1],ys[2],Math.max(H,view.top+view.height)];
      ctx.resetTransform();
      if(tall && camera.vertical) {
        ctx.drawImage(tall,0,0,canvas.width,canvas.height);
        dy[0]=dx[0]=0;
        dy[3]=H; dx[3]=W;
      } else if(tall && view.height>1300) {
        const h=Math.max(2968,view.height);
        ctx.drawImage(tall,-l*sx,Math.min(0,(475-h*.5-view.top)*sy),W*sx,h*sy);
        dy[0]=0;
        dy[3]=H;
      }
      for(let i=0;i<3;i++) for(let j=0;j<3;j++) {
        const x0=Math.round((dx[i]-l)*sx), x1=Math.round((dx[i+1]-l)*sx);
        const y0=Math.round((dy[j]-view.top)*sy), y1=Math.round((dy[j+1]-view.top)*sy);
        ctx.drawImage(img,xs[i]*img.width/W,ys[j]*img.height/H,(xs[i+1]-xs[i])*img.width/W,(ys[j+1]-ys[j])*img.height/H,
          x0,y0,x1-x0,y1-y0);
      }
      ctx.scale(sx,sy);
      ctx.translate(-l,-view.top);
      if(!paint && !camera.index && blink) {
        ctx.save();
        ctx.beginPath();
        for(let i=0;i<4;i+=2){
          ctx.moveTo(eyes[i]+65,eyes[i+1]);
          ctx.ellipse(eyes[i],eyes[i+1],65,52,0,0,2*Math.PI);
        }
        ctx.clip();
        ctx.globalAlpha=blink;
        ctx.drawImage(photos[1],0,0,W,H);
        ctx.restore();
      }
      if(pose.touch[2]>.025) {
        const [x,y,force]=pose.touch;
        const radius=70+Math.abs(swing)+Math.abs(bob);
        const light=ctx.createRadialGradient(x,y,4,x,y,radius);
        light.addColorStop(0,'rgba(250,213,182,'+(.26*force)+')');
        light.addColorStop(1,'rgba(250,213,182,0)');
        ctx.fillStyle=light;
        ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
      }
      previous={view,blink,swing,bob,stamp:now};
    }
    return {set,draw};
  }
  return {species,framing,contact,renderer,basic,smooth};
})();
