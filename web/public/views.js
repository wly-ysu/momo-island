// Coordinates in the 1672 × 941 camera plane. Each elliptical volume has
// center x/y, two radii and optional roll. Tails are tapered joint chains,
// traced separately for every animal, from the fixed base to the mobile tip.
const Views = (() => {
  const around = ['front','turn','side','far','rear','far','side','turn'];
  const labels = ['正面','左前方','左侧','左后方','背面','右后方','右侧','右前方','俯视','翻肚皮'];
  function camera(index) {
    const pose = index===8 ? 'over' : index===9 ? 'belly' : around[index];
    return { index, pose, right:index>4 && index<8, label:labels[index] };
  }
  const models = {
    turn:{
      skull:[648,386,163,144], nose:[550,450],
      ears:[[545,254,51,74,-.57],[706,253,58,78]],
      trunk:[[875,530,380,159],[690,515,172,184],[1093,535,161,146]],
      paws:[[432,649,125,49,-.32],[561,692,157,51,-.16],[1106,653,90,36,-.1]],
      belly:[908,611,147,75],
      tail:[[1212,533,46],[1299,575,48],[1337,630,53],[1300,665,52],[1200,696,44],[1065,711,41]],
      frame:[852,1200,773]
    },
    side:{
      skull:[573,364,150,126], nose:[426,402],
      ears:[[542,243,42,68,-.45],[601,260,54,85,-.25]],
      trunk:[[903,534,390,151],[632,512,137,163],[1111,531,175,144]],
      paws:[[405,638,127,40,-.2],[500,654,176,43,-.08],[1066,662,95,38]],
      belly:[861,613,163,77],
      tail:[[1233,514,42],[1300,571,52],[1328,641,50],[1284,683,49],[1172,713,46],[971,730,41]],
      frame:[844,1242,787]
    },
    far:{
      skull:[574,302,121,109], nose:[0,-400],
      ears:[[485,215,48,69,-.54],[637,193,45,68,.4]],
      trunk:[[820,566,330,182,.24],[631,476,147,164,-.25],[927,600,201,166]],
      paws:[[498,553,83,43,.16],[535,590,102,31,.35]],
      tail:[[977,611,58],[1026,708,66],[1124,759,63],[1256,750,60],[1382,694,55],[1493,630,47]],
      frame:[979,1284,846]
    },
    rear:{
      skull:[831,306,130,106], nose:[0,-400],
      ears:[[744,220,45,67,-.52],[921,218,44,65,.55]],
      trunk:[[830,557,236,189],[830,440,153,151],[697,626,121,111],[959,625,119,109]],
      paws:[],
      tail:[[819,598,55],[825,692,65],[901,751,60],[1036,766,61],[1165,725,60],[1310,670,52]],
      frame:[967,948,845]
    },
    over:{
      skull:[608,469,158,149], nose:[547,571],
      ears:[[509,337,51,85,-.68],[706,392,51,78,.66]],
      trunk:[[925,343,362,180,-.47],[695,490,176,194,.34],[1085,268,175,158,-.37]],
      paws:[[452,647,66,117,.61],[568,711,159,55,-.53]],
      tail:[[1174,203,45],[1253,265,48],[1300,360,55],[1307,457,49],[1250,561,47],[1147,629,49],[1052,640,45]],
      frame:[853,1155,815]
    },
    vertical:{
      skull:[313,315,155,132,-.5],nose:[309,351],
      ears:[[168,286,51,93,-1.05],[342,167,45,89,-.16]],
      trunk:[[499,640,223,379,-.34],[450,475,241,209,-.45],[555,844,270,210,.3]],
      paws:[[356,523,108,63,.52],[569,409,61,93,.34],[517,1090,58,90,-.7],[775,1016,89,57,.06]],
      belly:[521,747,194,277,-.22],
      tail:[[568,1035,59],[551,1164,66],[497,1240,66],[403,1289,62],[316,1281,54],[211,1219,48]],
      frame:[469,834,1357]
    },
    belly:{
      skull:[396,556,155,135,-.37], nose:[421,604],
      ears:[[229,589,72,43,.32],[343,427,46,80,-.58]],
      trunk:[[859,532,382,167,-.04],[589,545,163,151],[1104,533,166,155,-.3]],
      paws:[[630,408,91,51,.19],[651,568,89,59,-.37],[1224,461,55,87,.64],[1202,626,65,58]],
      belly:[848,533,333,192],
      tail:[[1214,555,43],[1343,582,49],[1443,610,49],[1519,641,43],[1545,661,35]],
      frame:[876,1525,757]
    }
  };

  const variations = {
    ragdoll:{
      vertical:{skull:[307,312,172,141,-.5],frame:[469,849,1419],
        tail:[[572,1025,54],[555,1169,78],[507,1260,82],[403,1310,93],[281,1300,90],[199,1243,68]]},
      turn:{skull:[648,393,177,156],ears:[[548,256,45,72,-.59],[713,264,58,81,.32]],
        tail:[[1194,509,65],[1304,574,71],[1357,649,82],[1281,686,76],[1171,706,62],[1052,724,46]]},
      side:{skull:[577,367,169,147],
        tail:[[1219,494,61],[1320,557,78],[1350,655,85],[1270,707,78],[1141,726,65],[968,748,46]]},
      far:{skull:[573,299,142,122],
        tail:[[993,607,61],[1048,711,71],[1174,761,74],[1301,736,71],[1435,685,87],[1502,650,80]]},
      rear:{skull:[831,317,149,122],
        tail:[[816,590,67],[822,706,72],[901,757,74],[1047,764,68],[1187,741,73],[1307,693,78]]},
      over:{nose:[556,532],skull:[609,465,185,173],
        tail:[[1189,195,68],[1264,272,76],[1313,394,81],[1304,494,78],[1227,591,83],[1122,628,86],[1030,642,62]]},
      belly:{skull:[395,550,168,146,-.39],
        tail:[[1214,553,59],[1358,586,69],[1482,612,70],[1554,660,44]]}
    },
    silver:{
      vertical:{frame:[469,841,1393],
        tail:[[562,1039,63],[552,1178,72],[497,1252,72],[404,1300,71],[302,1292,67],[216,1226,64]]},
      far:{skull:[575,299,128,109],trunk:[[831,573,338,178,.23],[634,482,155,166],[927,607,220,174]]},
      turn:{skull:[646,390,160,145],nose:[544,447]},
      over:{nose:[544,550]}
    },
    puppy:{
      vertical:{skull:[271,304,160,132,-.51],nose:[304,354],frame:[469,842,1419],
        ears:[[154,416,66,119,-.44],[419,262,97,53,.58]],
        paws:[[340,539,125,64,.34],[553,420,62,93,.02],[433,1070,62,96,-.53],[758,1031,92,57,-.33]],
        tail:[[551,1004,59],[560,1144,68],[509,1250,72],[427,1317,84],[307,1330,69],[202,1272,44]]},
      turn:{skull:[636,371,156,150],nose:[511,421],ears:[[516,351,38,84,.25],[764,388,73,137,.16]],
        tail:[[1205,529,50],[1296,572,54],[1345,639,56],[1282,679,57],[1192,698,48],[1081,730,34]]},
      side:{skull:[539,338,160,134],nose:[375,376],ears:[[626,395,84,132,.33]],
        tail:[[1220,489,44],[1302,552,55],[1346,632,54],[1304,684,55],[1179,721,49],[1015,755,30]]},
      far:{skull:[578,304,131,131],ears:[[469,349,56,99,.17],[694,300,34,74,-.48]],
        trunk:[[818,562,332,184,.23],[621,443,143,163],[920,603,207,168]],
        paws:[[474,567,87,49,.28],[541,592,98,43,.4]],
        tail:[[973,612,55],[1006,699,64],[1108,758,62],[1254,740,59],[1399,700,62],[1539,634,39]]},
      rear:{skull:[831,286,134,125],ears:[[703,328,43,100,.29],[972,330,42,98,-.28]],
        tail:[[819,616,51],[815,706,53],[916,757,57],[1055,763,58],[1205,712,60],[1323,686,51]]},
      over:{skull:[604,465,145,165],nose:[520,559],ears:[[443,443,34,84,.21],[755,483,64,135,.16]],
        tail:[[1195,206,54],[1269,284,52],[1314,396,64],[1296,510,67],[1226,596,57],[1123,656,42],[1046,664,29]]},
      belly:{skull:[381,552,148,147,-.4],nose:[411,592],ears:[[252,641,103,58,.57],[491,492,108,54,.63]],
        tail:[[1234,556,52],[1358,596,65],[1465,621,62],[1548,668,39]]}
    },
    bunny:{
      vertical:{skull:[348,334,143,153,-.5],nose:[367,391],frame:[469,840,1265],
        ears:[[131,420,44,175,.47],[486,264,147,45,.56]],
        paws:[[356,547,107,62,.51],[550,495,62,90,.36],[391,1137,69,95,.25],[716,1061,100,68,.6]],
        tail:[[560,1060,44],[562,1137,72]]},
      turn:{skull:[637,387,150,155],nose:[561,454],ears:[[499,473,45,147,.51],[795,451,61,180,-.27]],
        tail:[[1194,542,48],[1273,547,74]]},
      side:{skull:[570,387,154,150],nose:[422,433],ears:[[647,460,71,174,.03]],
        tail:[[1251,583,49],[1329,596,65]]},
      far:{skull:[582,304,131,111],ears:[[520,391,59,139,.48],[727,327,45,95,-.57]],
        trunk:[[818,567,332,186,.24],[625,470,152,151],[935,615,200,154]],
        tail:[[992,660,61],[1054,709,76]],frame:[786,888,802]},
      rear:{skull:[837,306,132,107],ears:[[670,437,47,161,.52],[1001,430,46,157,-.55]],
        paws:[[665,739,72,41],[1026,740,68,41]],tail:[[841,661,42],[841,721,75]],frame:[835,684,818]},
      over:{skull:[612,467,146,169],nose:[562,576],ears:[[452,509,57,172,.56],[801,526,76,189,-.28]],
        tail:[[1179,238,57],[1244,172,73]],frame:[835,1086,820]},
      belly:{skull:[392,549,147,151,-.42],nose:[458,592],ears:[[222,633,52,140,.43],[506,466,115,39,.54]],
        tail:[[1211,588,48],[1268,578,71]],frame:[742,1313,785]}
    }
  };

  function describe(key,index,portrait=typeof innerWidth==='number' && innerWidth<innerHeight*.94) {
    const c=camera(index);
    c.vertical=index===9 && portrait;
    if(c.vertical) c.pose='vertical';
    const model={...c,...models[c.pose],...variations[key]?.[c.pose]};
    if(!c.right) return model;
    // Right-view photography uses its own light, shadows and room. Reflect
    // the joint definitions, then apply the offset measured in each frame.
    const delta=c.pose==='side'?27:c.pose==='turn'?33:35;
    function reflect(point,dx=0) {
      const p=point.slice();
      p[0]=1672-p[0]+dx;
      if(p.length>4) p[4]*=-1;
      return p;
    }
    model.skull=reflect(model.skull,delta);
    model.nose=reflect(model.nose,delta);
    for(const parts of ['ears','trunk','paws']) {
      model[parts]=model[parts].map(p=>reflect(p,parts==='trunk'?20:delta));
    }
    if(model.belly) model.belly=reflect(model.belly,22);
    model.tail=model.tail.map(p=>reflect(p,4));
    model.frame=reflect(model.frame,16);
    if (key==='bunny') {
      if(index===7) model.tail=[[403,570,48],[348,588,66]];
      if(index===6) model.tail=[[384,610,49],[331,617,66]];
      if(index===5) {
        model.tail=[[608,673,58],[541,725,72]];
        model.frame=[874,958,820];
        model.ears=[[992,357,54,130,.37],[1213,380,51,148,-.37]];
      }
    }
    if(key==='puppy' && index===5) {
      model.tail=[[682,644,56],[632,722,65],[530,769,62],[388,780,65],[246,755,57],[144,696,41]];
      model.ears=[[997,304,46,97,.48],[1230,304,33,95,-.33]];
      model.frame=[710,1336,856];
    }
    return model;
  }

  function ellipse(x,y,shape) {
    let dx=x-shape[0],dy=y-shape[1];
    if (shape[4]) {
      const s=Math.sin(shape[4]),c=Math.cos(shape[4]),h=dx;
      dx=c*dx+s*dy;
      dy=c*dy-s*h;
    }
    dx/=shape[2]; dy/=shape[3];
    return Math.sqrt(dx*dx+dy*dy);
  }
  function nearest(x,y,shapes) {
    let d=99;
    for (const shape of shapes) d=Math.min(d,ellipse(x,y,shape));
    return d;
  }
  // Closest point on any segment. Keep both radius and joint position
  // continuous at the bends, also when the visible side is reversed.
  function trace(x,y,tail) {
    let best=Infinity,where=0;
    for(let i=1;i<tail.length;i++) {
      const a=tail[i-1],b=tail[i],dx=b[0]-a[0],dy=b[1]-a[1];
      const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));
      const px=x-a[0]-dx*t,py=y-a[1]-dy*t;
      const r=a[2]+t*(b[2]-a[2]);
      const d=(px*px+py*py)/(r*r);
      if(d<best) { best=d; where=i-1+t; }
    }
    return {d:Math.sqrt(best), t:where/(tail.length-1)};
  }
  function sample(camera,x,y) {
    const {d:tail,t}=trace(x,y,camera.tail);
    return {
      tail, t, face:ellipse(x,y,camera.skull),
      ear:nearest(x,y,camera.ears), paw:nearest(x,y,camera.paws),
      back:nearest(x,y,camera.trunk), belly:camera.belly?ellipse(x,y,camera.belly):99
    };
  }
  function hit(camera,x,y,pad) {
    const q=sample(camera,x,y);
    // A large touch target is helpful on the tip. At its root keep the
    // target tight, so brushing the spine cannot accidentally hit the tail.
    const root=camera.tail[0];
    const atSpine=camera.pose==='rear' && y<root[1]-13;
    if(!atSpine && q.tail<1.09+(.12+pad*.36)*q.t) return 'tail';
    if(q.face<.39 && q.ear>.54) return 'face';
    if(q.ear<.99+pad*.14 && (q.back>.59 || q.ear<.8)) return 'ear';
    if(q.face<1.07+pad*.14) return y>camera.nose[1]+12 && camera.nose[1]>0?'chin':'face';
    if(q.paw<1.08+pad*.21) return 'paw';
    if(q.belly<(camera.index===9?1.03+pad*.1:.91)) return 'belly';
    if(q.back<1.05+pad*.1) return 'back';
    return null;
  }

  return {describe,hit,sample};
})();
