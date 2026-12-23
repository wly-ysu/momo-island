'use strict';
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const project = path.resolve(__dirname, '..');
const source = path.resolve(project, '../web/public');
const build = path.join(project, 'build');
const shapes = path.join(project, 'data');
const {Animals,Views} = vm.runInNewContext(['views.js','portrait.js'].map(file => fs.readFileSync(path.join(source,file),'utf8')).join('\n')+'\n;({Animals,Views})',{}, {timeout:1000});
const keys = ['kitty','ragdoll','puppy','silver','bunny'];
const poses = ['', '-turn','-side','-far','-rear','-right-far','-right-side','-right-turn','-over','-belly'];
const frames = keys.flatMap((key, i) => poses.map((suffix, n) => {
  const tag=key+suffix;
  const breed=Animals.species[key];
  let rig=Views.describe(key,n,false);
  if (!n) {
    const [x,y]=breed.skull;
    const [fl,fr,fy]=breed.feet;
    rig={...rig, skull:breed.skull, nose:breed.nose, ears:
      key==='bunny'?[[630,447,94,200,.29],[1044,450,94,200,-.29]]:
      key==='puppy'?[[620,373,82,166,.16],[1046,373,82,166,-.16]]:
        [[x-144,261,70,112,-.37],[x+145,257,69,112,.36]],
      trunk:[breed.body,[x,571,262,156]],paws:[[fl,fy,89,69],[fr,fy,89,69]],
      belly:[0,0,1,1],tail:[]};
  }
  return {id:i*10+n,key,n,breed,tag,rig,photo:path.join(source,'assets',tag+'.webp'),shape:path.join(shapes,tag+'.hits')};
}));
module.exports={project,source,build,shapes,keys,frames,poses,Animals,Views};
