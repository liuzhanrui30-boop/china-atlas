const adminPath = '/manage';
const itemPath = /^\/(media|inbox|unpublish|visibility)\/([a-f0-9-]{36})$/;
const encoder = new TextEncoder();
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};
const cookieOptions = 'Path=/; Secure; HttpOnly; SameSite=Lax';
const json = (data, status = 200) => Response.json(data, { status, headers });
const page = (html, status = 200, referrer = 'no-referrer') => new Response(html, { status, headers: { ...headers, 'Referrer-Policy': referrer, 'Content-Type': 'text/html; charset=utf-8' } });
const invalid = (status = 400) => json({ error: 'Request could not be completed.' }, status);
const trim = (value) => typeof value === 'string' ? value.trim() : '';

function matches(a, b) {
  if (typeof b !== 'string' || !b || typeof a !== 'string' || a.length !== b.length) return false;
  let different = 0;
  for (let i = 0; i < a.length; i++) different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return different === 0;
}
function readCookie(request, key) {
  const pair = request.headers.get('Cookie')?.split(';').map(s => s.trim()).find(s => s.startsWith(key + '='));
  return pair?.slice(key.length + 1);
}
async function body(request, limit) {
  const header = request.headers.get('Content-Length');
  const length = header !== null && /^\d+$/.test(header) ? Number(header) : undefined;
  if (length > limit) return;
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks = [];
  function collect(capacity) {
    const bytes = new Uint8Array(capacity);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    chunks.length = 0;
    return bytes;
  }
  let buffer = length === undefined ? undefined : new Uint8Array(length);
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.length > (length ?? limit)) {
      await reader.cancel().catch(() => {});
      return;
    }
    // Joining 64 MiB of chunks into a second copy exhausts a 128 MB Worker.
    // Switch a large, unframed upload to one bounded buffer while still small.
    if (!buffer && size && size + value.length > 8 * 1024 * 1024) buffer = collect(limit);
    if (buffer) buffer.set(value, size);
    else chunks.push(value);
    size += value.length;
  }
  if (length !== undefined) return size === length ? buffer : undefined;
  if (buffer) return buffer.subarray(0, size);
  return chunks.length === 1 ? chunks[0] : collect(size);
}
function sameOrigin(request, url) {
  return request.headers.get('Origin') === url.origin;
}
function fileResponse(request, bytes, type, encoding) {
  const extra = { ...headers, 'Content-Type': type };
  if (encoding) extra['Content-Encoding'] = encoding;
  if (!encoding) extra['Accept-Ranges'] = 'bytes';
  const responseOptions = { headers: extra, ...(encoding ? { encodeBody: 'manual' } : {}) };
  const range = !encoding && request.headers.get('Range');
  let content = bytes, status = 200;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': 'bytes */' + bytes.length } });
    const start = match[1] ? Number(match[1]) : Math.max(0, bytes.length - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), bytes.length - 1) : bytes.length - 1;
    if (start > end || start >= bytes.length) return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': 'bytes */' + bytes.length } });
    extra['Content-Range'] = `bytes ${start}-${end}/${bytes.length}`;
    content = bytes.subarray(start, end + 1);
    status = 206;
  }
  extra['Content-Length'] = String(content.length);
  return new Response(request.method === 'HEAD' ? null : content, { ...responseOptions, status });
}

function mediaType(bytes) {
  const prefix = (values) => values.every((value, index) => bytes[index] === value);
  if (prefix([255, 216, 255])) return { kind: 'photo', mime: 'image/jpeg' };
  if (prefix([137, 80, 78, 71, 13, 10, 26, 10])) return { kind: 'photo', mime: 'image/png' };
  if (bytes.length >= 12 && prefix([bytes[0], bytes[1], bytes[2], bytes[3], 102, 116, 121, 112]) &&
      /^(isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(String.fromCharCode(...bytes.subarray(8, 12)))) {
    return { kind: 'video', mime: 'video/mp4' };
  }
}
async function publish(request, url, env) {
  const fields = ['city', 'author', 'title'].map(key => trim(url.searchParams.get(key)));
  if (fields.some(value => !value || value.length > 160) || url.searchParams.get('permission') !== 'yes') return invalid();
  const data = await body(request, 64 * 1024 * 1024);
  if (!data) return invalid(413);
  const result = mediaType(data);
  if (!result) return invalid(415);
  const id = crypto.randomUUID();
  await env.BUCKET.put(id, data, { httpMetadata: { contentType: result.mime } });
  try {
    await env.DB.prepare('INSERT INTO media(id,city,author,title,kind,mime,created) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, ...fields, result.kind, result.mime, new Date().toISOString()).run();
  } catch (failure) {
    await env.BUCKET.delete(id);
    throw failure;
  }
  return json({ id }, 201);
}
async function uploaded(request, env, id, publicOnly=false) {
  const record = await env.DB.prepare('SELECT mime FROM media WHERE id=?'+(publicOnly?' AND public_tag IS NOT NULL':'')).bind(id).first();
  if (!record) return invalid(404);
  const range = request.headers.get('Range');
  const file = request.method === 'HEAD'
    ? await env.BUCKET.head(id) : await env.BUCKET.get(id, range ? { range: request.headers } : undefined);
  if (!file) return invalid(404);
  const extra = { ...headers, 'Content-Type': record.mime, 'Accept-Ranges': 'bytes', 'Content-Length': String(file.size) };
  if (range && file.range) {
    const start = 'suffix' in file.range ? Math.max(0, file.size - file.range.suffix) : file.range.offset ?? 0;
    const length = 'suffix' in file.range ? file.size - start : file.range.length ?? file.size - start;
    extra['Content-Length'] = String(length);
    extra['Content-Range'] = `bytes ${start}-${start + length - 1}/${file.size}`;
    return new Response(file.body ?? null, { status: 206, headers: extra });
  }
  return new Response(file.body ?? null, { headers: extra });
}
async function inbox(data, env) {
  const kind = trim(data?.kind), details = trim(data?.details), email = trim(data?.email), route = trim(data?.route);
  if (!['feedback', 'planning'].includes(kind) || details.length < 5 || details.length > 2000 || email.length > 160 ||
      ((email || kind === 'planning') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || route.length > 240) return invalid();
  const latest = new Date(Date.now() - 60000).toISOString();
  const id = crypto.randomUUID();
  const saved = await env.DB.prepare('INSERT INTO inbox SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM inbox WHERE submitted >= ?) < 30')
    .bind(id, kind, details, email, route, new Date().toISOString(), latest).run();
  return saved.meta.changes ? json({ id }, 201) : invalid(429);
}
async function translate(data, env) {
  const query = trim(data?.query);
  if (!query || encoder.encode(query).length > 500 || typeof data.reverse !== 'boolean') return invalid();
  const minute = new Date().toISOString().slice(0, 16);
  const limit = await env.DB.prepare('INSERT INTO translation_limit VALUES (?,1) ON CONFLICT(period) DO UPDATE SET used=used+1 WHERE used<25')
    .bind(minute).run();
  if (!limit.meta.changes) return invalid(429);
  const signal = AbortSignal.timeout(7800);
  const params = new URLSearchParams({ q: query, langpair: data.reverse ? 'zh-CN|en' : 'en|zh-CN' });
  for (const endpoint of ['https://api.mymemory.translated.net/get', 'https://mymemory.translated.net/api/get']) {
    try {
      const reply = await fetch(endpoint + '?' + params, { signal, redirect: 'manual' });
      if (!reply.ok) continue;
      const result = await reply.json();
      const translatedText = result.responseData?.translatedText;
      if (Number(result.responseStatus) === 200 && !result.quotaFinished && trim(translatedText)) {
        return json({ responseStatus: 200, responseData: { translatedText } });
      }
    } catch {
      if (signal.aborted) break;
    }
  }
  return invalid(503);
}

export default {
  async fetch(request, env, context) {
    try {
      if (env.ATLAS_MAINTENANCE === '1') return invalid(503);
      const url = new URL(request.url);
      const pathname = url.pathname;
      if (/^\/(?:copies|erased)(?:\/|$)/.test(pathname)) return invalid(404);
      const method = request.method;
      if (['/api/health','/api/diagnostics','/api/sync','/api/backup','/api/plan','/api/plan/status','/api/apple/notifications','/api/membership/apple','/api/membership/apple/notifications','/api/membership/play','/api/membership/play/notifications',
           '/api/support','/api/support/agency','/api/rates','/api/weather','/api/language','/api/sign','/api/guide'].includes(pathname)) {
        const bindings=context?.waitUntil?Object.assign(Object.create(env),{defer:job=>context.waitUntil(job)}):env;
        return await AtlasGateway.gateway(request,bindings,body);
      }
      // The public static site must never fall through to the preview file map.
      if (env.ASSETS && !/^\/(?:manage|api|public|media|inbox|visibility|unpublish)(?:\/|$)/.test(pathname)) {
        if (method !== 'GET' && method !== 'HEAD') return invalid(405);
        if (pathname === '/') return Response.redirect(AtlasGateway.webAddress+'/',302);
        return await env.ASSETS.fetch(request);
      }
      const sites = typeof FILES !== 'undefined' && !env.ASSETS && env.ATLAS_HOSTING === 'chatgpt-sites';
      // A no-referrer navigation POST can send Origin: null. Preserve the
      // same-origin check for the form without exposing a referrer off-site.
      const login = (failed=false) => page(AtlasGateway.loginHTML(sites,failed),failed?403:200,'same-origin');
      const identifiedOwner = sites && Boolean(trim(request.headers.get('oai-authenticated-user-id'))) &&
        matches(request.headers.get('oai-authenticated-user-email')?.toLowerCase(), env.ATLAS_OWNER_EMAIL?.toLowerCase());
      const session = readCookie(request, 'atlas_admin');
      const admin = identifiedOwner || (session && await AtlasGateway.adminSession(session,env.ATLAS_ADMIN_KEY,url.origin));
      const invited = matches(readCookie(request, 'atlas_invite'), env.ATLAS_INVITE);
      const invite = pathname === '/' && method === 'GET' && matches(url.searchParams.get('invite'), env.ATLAS_INVITE);
      if (method==='GET' && pathname==='/manage/overview' && admin) return json(await AtlasGateway.overview(env));
      if (method==='GET' && pathname==='/manage/places' && admin) return json(MEDIA_TAGS);
      if (pathname==='/public/media' || pathname.startsWith('/public/media/')) {
        const origin=request.headers.get('Origin');
        if(!AtlasGateway.allowedOrigin(origin,url,env))return invalid(403);
        const cors={Vary:'Origin',...(origin?{'Access-Control-Allow-Origin':origin}:{}),'Access-Control-Expose-Headers':'Content-Length, Content-Range, Accept-Ranges'};
        if(method==='OPTIONS')return new Response(null,{status:204,headers:{...cors,'Access-Control-Allow-Headers':'range','Access-Control-Allow-Methods':'GET, HEAD, OPTIONS'}});
        if(!['GET','HEAD'].includes(method))return invalid(405);
        if(pathname==='/public/media'){
          const tag=url.searchParams.get('tag');
          const q="SELECT id,city,author,title,kind,created,public_tag AS tag FROM media WHERE public_tag>''";
          const query=tag?env.DB.prepare(q+' AND public_tag=? ORDER BY created DESC LIMIT 60').bind(tag):env.DB.prepare(q+' ORDER BY created DESC LIMIT 500');
          return Response.json((await query.all()).results,{headers:{...headers,...cors}});
        }
        const id=pathname.slice('/public/media/'.length);
        if(!/^[a-f0-9-]{36}$/.test(id))return invalid(404);
        const file=await uploaded(request,env,id,true);
        for(const [name,value] of Object.entries(cors))file.headers.set(name,value);
        return file;
      }
      if (method === 'GET' && pathname === adminPath) return admin ? page(ADMIN_HTML) : login();
      if (method === 'POST' && pathname === adminPath + '/login' && sameOrigin(request, url)) {
        if (!await AtlasGateway.checkLoginRate(env.DB,request,env)) return invalid(429);
        const bytes = await body(request, 256);
        const key = bytes && new URLSearchParams(new TextDecoder().decode(bytes)).get('key');
        if (!matches(key, env.ATLAS_ADMIN_KEY)) return login(true);
        return new Response(null, { status: 303, headers: {
          ...headers, Location: adminPath, 'Set-Cookie': await AtlasGateway.adminCookie(key,url.origin),
        } });
      }
      if (!invited && !invite && !admin) return pathname === '/'
        ? page('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>China Atlas</title><h1>China Atlas</h1><p>请使用完整的体验邀请链接打开。</p></html>', 404)
        : invalid(404);
      const item = itemPath.exec(pathname);
      if (method === 'POST') {
        if (!sameOrigin(request, url)) return invalid(403);
        if (admin && request.headers.get('X-Atlas-Admin') === '1') {
          if (['/manage/support','/manage/guides'].includes(pathname) && request.headers.get('Content-Type')?.split(';')[0]==='application/json') {
            const bytes=await body(request,8000);
            if(!bytes)return invalid(413);
            let data;
            try{data=JSON.parse(new TextDecoder().decode(bytes))}catch{return invalid()}
            const result=pathname==='/manage/guides'?await AtlasGateway.manageGuide(env.DB,data,url.origin,env.referenceCache):await AtlasGateway.manageFeedback(env.DB,data,env);
            if(result?.conflict)return invalid(409);
            return result ? json(result) : invalid();
          }
          if (pathname === '/api/media') return await publish(request, url, env);
          if (item?.[1] === 'inbox') {
            await AtlasGateway.rememberDeletion(env,{kind:'inbox',id:item[2]});
            await env.DB.prepare('DELETE FROM inbox WHERE id=?').bind(item[2]).run();
            return json({ removed: true });
          }
          if(item?.[1]==='visibility'){
            const tag=url.searchParams.get('tag');
            if(!tag || (tag!=='private' && !Object.hasOwn(MEDIA_TAGS,tag)))return invalid();
            const changed=await env.DB.prepare('UPDATE media SET public_tag=? WHERE id=?').bind(tag==='private'?null:tag,item[2]).run();
            return changed.meta.changes?json({ok:true}):invalid(404);
          }
          if (item?.[1] === 'unpublish') {
            await AtlasGateway.rememberDeletion(env,{kind:'media',id:item[2]});
            await env.DB.prepare('DELETE FROM media WHERE id=?').bind(item[2]).run();
            await env.BUCKET.delete(item[2]);
            return json({ removed: true });
          }
        }
        if (['/api/preview-inbox', '/api/translate'].includes(pathname) &&
            request.headers.get('X-Atlas-Preview') === '1' && request.headers.get('Content-Type')?.split(';')[0] === 'application/json') {
          const bytes = await body(request, 12000);
          if (!bytes) return invalid(413);
          let data;
          try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch { return invalid(); }
          return pathname === '/api/translate' ? await translate(data, env) : await inbox(data, env);
        }
        return invalid(404);
      }
      if (method !== 'GET' && method !== 'HEAD') return invalid(405);
      if (pathname === '/api/media') return json((await env.DB.prepare('SELECT id,city,author,title,kind,created,public_tag AS tag FROM media ORDER BY created DESC LIMIT 1000').all()).results);
      if (pathname === '/api/inbox' && admin) return json((await env.DB.prepare('SELECT * FROM inbox ORDER BY submitted DESC LIMIT 500').all()).results);
      if (item?.[1] === 'media') return await uploaded(request, env, item[2]);
      if (typeof FILES === 'undefined' || env.ASSETS) return invalid(404);
      if (/^\/assets\/assets\/temple-film\.[a-f0-9]+\.mp4$/.test(pathname) ||
          /^\/assets\/assets\/(cities|sights|regions)\/[a-z0-9-]+\.[a-f0-9]+\.(jpg|png|mp4)$/.test(pathname)) {
        // Apply no-referrer to the cross-origin hop for bundled images and films.
        return new Response(null,{status:302,headers:{...headers,Location:AtlasGateway.webAddress+pathname}});
      }
      const route=/^\/(trips|assistant|toolkit|plan|route|routes|journals|city|place|region|journey)(\/[^/]+)?\/?$/.test(pathname);
      const file = FILES.get(route?'/':pathname);
      if (!file) return invalid(404);
      const [base64, type, compressed] = file;
      const acceptsGzip = (request.headers.get('Accept-Encoding') ?? '').includes('gzip');
      const bytes = Uint8Array.fromBase64(base64);
      const plain = compressed && !acceptsGzip ? new Uint8Array(await new Response(
        new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
      ).arrayBuffer()) : bytes;
      const response = fileResponse(request, plain, type, compressed && acceptsGzip ? 'gzip' : '');
      if (pathname === '/' || route) response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
      if (compressed) response.headers.set('Vary', 'Accept-Encoding');
      if (invite) response.headers.append('Set-Cookie', `atlas_invite=${env.ATLAS_INVITE}; Max-Age=2592000; ${cookieOptions}`);
      return response;
    } catch {
      return invalid(500);
    }
  },
};
