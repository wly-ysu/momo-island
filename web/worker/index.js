const page = /* document */ null;
const pets = ['kitty', 'ragdoll', 'puppy', 'silver', 'bunny'];
const validToken = t => typeof t === 'string' && /^[0-9a-f]{32}$/.test(t);

function json(value, status = 200) {
  return Response.json(value, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin'
    }
  });
}

async function stats(request, db, url) {
  const queries = [];
  if (request.method === 'POST') {
    // The public site forwards this same-origin request through Netlify.
    // Keep the original origin for the existing site. Never trust a wildcard.
    const caller = request.headers.get('origin');
    if ((caller !== url.origin && caller !== 'https://momodao.netlify.app') ||
        request.headers.get('sec-fetch-site') === 'cross-site') {
      return json({error:'origin'}, 403);
    }
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
      return json({error:'format'}, 415);
    }
    if (Number(request.headers.get('content-length')) > 256) return json({error:'size'}, 413);
    let data;
    try {
      // Bound even a chunked body before allocating the JSON string.
      const reader = request.body?.getReader();
      if (!reader) return json({error:'input'}, 400);
      let raw = '';
      const decoder = new TextDecoder();
      for (;;) {
        const {done, value} = await reader.read();
        if (done) break;
        if (raw.length + value.length > 256) {
          reader.cancel().catch(()=>{});
          return json({error:'size'}, 413);
        }
        raw += decoder.decode(value);
      }
      data = JSON.parse(raw);
    } catch { return json({error:'input'}, 400); }
    const {online, pet, mark} = data || {};
    const touching = pet !== undefined || mark !== undefined;
    if (!validToken(online) || (touching && (!pets.includes(pet) || !validToken(mark) || mark===online))) {
      return json({error:'input'}, 400);
    }

    queries.push(
      db.prepare('DELETE FROM online_visitors WHERE token IN (SELECT token FROM online_visitors WHERE last_seen <= unixepoch() - 60 LIMIT 128)'),
      db.prepare(`INSERT INTO online_visitors(token, last_seen) VALUES(?1, unixepoch())
        ON CONFLICT(token) DO UPDATE SET last_seen=excluded.last_seen
        WHERE last_seen < excluded.last_seen`).bind(online)
    );
    if (touching) {
      // D1 executes a batch atomically. A retry or a second tab cannot score twice.
      // A separate random token per pet keeps the long-lived records unrelated.
      queries.push(
        db.prepare(`INSERT INTO pet_popularity(pet, visitors)
          SELECT ?1, 1 WHERE NOT EXISTS
            (SELECT 1 FROM pet_visitors WHERE pet=?1 AND token=?2)
          ON CONFLICT(pet) DO UPDATE SET visitors=visitors+1`).bind(pet,mark),
        db.prepare('INSERT OR IGNORE INTO pet_visitors(pet, token) VALUES(?1, ?2)').bind(pet,mark)
      );
    }
  } else if (request.method !== 'GET') {
    return json({error:'method'}, 405);
  }

  queries.push(
    db.prepare('SELECT COUNT(*) AS n FROM online_visitors WHERE last_seen > unixepoch() - 60'),
    db.prepare('SELECT pet, visitors FROM pet_popularity')
  );
  const result = await db.batch(queries);
  const counts = Object.fromEntries(pets.map(pet => [pet, 0]));
  for (const {pet, visitors} of result.at(-1).results) {
    if (pets.includes(pet)) counts[pet] = visitors;
  }
  return json({online:result.at(-2).results[0].n, counts});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/island') {
      try { return await stats(request, env.DB, url); }
      catch (error) {
        console.error('Island stats unavailable',error.name);
        return json({error:'unavailable'}, 503);
      }
    }
    if (request.method === 'GET' || request.method === 'HEAD') {
      if (page && (url.pathname === '/' || url.pathname === '/index.html')) {
        return new Response(request.method === 'HEAD' ? null : page, {
          headers:{'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-cache'}
        });
      }
      if (env.ASSETS) return env.ASSETS.fetch(request);
    }
    return new Response('Not found', {status:404});
  }
};
