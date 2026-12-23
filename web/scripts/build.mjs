import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const from = file => path.join(root, file);
const read = file => readFile(from(file), 'utf8');
const copy = (a, b) => cp(from(a), from(b), { recursive: true });


await mkdir(from('dist/server'), {recursive:true});
await mkdir(from('dist/.openai'), {recursive:true});
await copy('public', 'dist/client');
await copy('drizzle', 'dist/.openai/drizzle');

// Serve the same document whether the CDN or the Worker receives a root request.
const html = await read('public/index.html');
const worker = await read('worker/index.js');
if (!worker.includes('/* document */ null')) throw Error('No document placeholder');
await writeFile(from('dist/server/index.js'), worker.replace('/* document */ null', () => JSON.stringify(html)));
console.log('Built static files, Worker and migrations.');
