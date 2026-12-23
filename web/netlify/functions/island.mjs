// The alias only serves the existing island. Keep its upstream address,
// credentials and response headers out of browsers and public assets.
export const config = { path: '/api/island' };

const pets = ['kitty', 'ragdoll', 'puppy', 'silver', 'bunny'];
const validToken = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const validCount = n => Number.isSafeInteger(n) && n >= 0;
const json = (body,status=200) => Response.json(body, { status, headers: {
  'cache-control':'private, no-store',
  'cross-origin-resource-policy':'same-origin',
  'x-content-type-options':'nosniff'
}});

export async function serve(request, source, send=fetch) {
  if (!['GET','POST'].includes(request.method)) return json({error:'method'},405);
  if (!source || !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.chatgpt\.site\/?$/.test(source)) {
    return json({error:'unavailable'},503);
  }
  const target = new URL('/api/island',source);
  const options = {method:request.method,redirect:'error',signal:AbortSignal.timeout(6500)};
  if (request.method==='POST') {
    if (request.headers.get('origin')!==new URL(request.url).origin ||
        request.headers.get('sec-fetch-site')==='cross-site') return json({error:'origin'},403);
    if (request.headers.get('content-type')?.split(';')[0].trim()!=='application/json') return json({error:'format'},415);
    if (Number(request.headers.get('content-length'))>256) return json({error:'size'},413);
    try {
      const reader=request.body?.getReader();
      if (!reader) return json({error:'input'},400);
      let text='';
      const decoder=new TextDecoder();
      for (;;) {
        const {value,done}=await reader.read();
        if (done) break;
        if (value.length+text.length>256) {
          reader.cancel().catch(()=>{});
          return json({error:'size'},413);
        }
        text+=decoder.decode(value);
      }
      const {online,pet,mark}=JSON.parse(text);
      if (!validToken(online) || ((pet!==undefined || mark!==undefined) &&
          (!pets.includes(pet) || !validToken(mark) || online===mark))) return json({error:'input'},400);
      // One fixed endpoint. Only the anonymous visit fields leave this host.
      options.headers = {'content-type':'application/json',origin:target.origin};
      options.body = JSON.stringify({online,pet,mark});
    } catch {return json({error:'input'},400);}
  }
  try {
    const response=await send(target,options);
    if (!response.ok) return json({error:'upstream'},response.status===429?429:502);
    const {online,counts}=await response.json();
    if (!validCount(online) || !pets.every(key=>validCount(counts?.[key]))) return json({error:'upstream'},502);
    return json({online, counts:Object.fromEntries(pets.map(key=>[key,counts[key]]))});
  } catch {return json({error:'unavailable'},503);}
}

export default function handler(request) {
  return serve(request, process.env.MOMO_ORIGIN);
}
