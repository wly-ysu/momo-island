import {fileURLToPath} from 'node:url';
import {join, relative, sep} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtemp, mkdir, readdir, readFile, writeFile} from 'node:fs/promises';

// Prepare an isolated static release. Only Netlify reads the upstream hostname.
// The database, migration files, local credentials and source tree stay out.
const upstream = process.env.MOMO_ORIGIN?.replace(/\/$/, '') ?? '';
if (!/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.chatgpt\.site$/.test(upstream)) {
  throw Error('Set MOMO_ORIGIN to the production Sites origin, without a path.');
}
const label = new URL(upstream).hostname.split('.')[1];
const root = fileURLToPath(new URL('../public/', import.meta.url));
const inputs = await readdir(root,{recursive:true,withFileTypes:true});
const contents = new Map();
for (const item of inputs) {
  const name = relative(root,join(item.parentPath,item.name)).split(sep).join('/');
  if (item.isDirectory() && name==='assets') continue;
  if (!item.isFile() || !/^(?:index\.html|[a-z-]+\.(?:js|css)|assets\/[a-z0-9-]+\.(?:mp3|webp|svg))$/.test(name)) {
    throw Error('Unexpected file under public/. Review the static release.');
  }
  const bytes=await readFile(join(root,name));
  if (bytes.includes(label) || bytes.includes('.chatgpt.site')) throw Error('Remove the source address from '+name);
  contents.set(name,bytes);
}
for (const file of ['index.html','island.js','island.css','popularity.js','assets/kitty.webp']) {
  if (!contents.has(file)) throw Error('Missing '+file);
}
contents.set('_redirects','/api/island   '+upstream+'/api/island   200!\n');
contents.set('_headers',[
  '/*','  Referrer-Policy: no-referrer','  X-Content-Type-Options: nosniff',
  '/assets/*','  Cache-Control: public, max-age=86400',
  '/index.html','  Cache-Control: public, max-age=0, must-revalidate',''
].join('\n'));

const folder=await mkdtemp(join(tmpdir(),'momodao-'));
const publication=join(folder,'public');
await mkdir(join(publication,'assets'),{recursive:true});
for (const [name,bytes] of contents) await writeFile(join(publication,name),bytes,{flag:'wx'});
console.log('Netlify Drop folder:',publication);
