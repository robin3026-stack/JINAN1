const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.json': 'application/json; charset=utf-8',
};

function getContentType(key) {
  const lower = key.toLowerCase();
  for (const [ext, type] of Object.entries(MIME_TYPES)) {
    if (lower.endsWith(ext)) return type;
  }
  return 'application/octet-stream';
}

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const url = new URL(request.url);
    let key = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
    if (!key) key = 'index.html';

    const rangeHeader = request.headers.get('Range');
    const object = await env.R2.get(
      key,
      rangeHeader ? { range: request.headers } : undefined
    );

    if (!object) {
      return new Response('Not Found', { status: 404 });
    }

    const headers = new Headers();
    object.writeHttpMetadata(headers);
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', getContentType(key));
    }
    headers.set('ETag', object.httpEtag);
    headers.set('Accept-Ranges', 'bytes');

    const isAudio = /\.(mp3|m4a)$/i.test(key);
    headers.set(
      'Cache-Control',
      isAudio ? 'public, max-age=86400' : 'public, max-age=300'
    );

    if (rangeHeader && object.range) {
      const { offset = 0, length = object.size } = object.range;
      const end = offset + length - 1;
      headers.set('Content-Range', `bytes ${offset}-${end}/${object.size}`);
      headers.set('Content-Length', String(length));
      return new Response(request.method === 'HEAD' ? null : object.body, {
        status: 206,
        headers,
      });
    }

    headers.set('Content-Length', String(object.size));
    return new Response(request.method === 'HEAD' ? null : object.body, {
      status: 200,
      headers,
    });
  },
};
