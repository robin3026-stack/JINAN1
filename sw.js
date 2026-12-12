const CACHE_PREFIX = 'jinan-audio-';
const AUDIO_CACHE = `${CACHE_PREFIX}v1`;
const AUDIO_EXT_RE = /\.(mp3|m4a)$/i;
const inFlight = new Map();

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== AUDIO_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !AUDIO_EXT_RE.test(url.pathname)) {
    return;
  }

  event.respondWith(handleAudioRequest(request, url));
});

function audioMimeType(pathname, response) {
  const headerType = response && response.headers.get('Content-Type');
  if (headerType && headerType !== 'application/octet-stream') {
    return headerType;
  }
  return /\.mp3$/i.test(pathname) ? 'audio/mpeg' : 'audio/mp4';
}

async function ensureCachedAudio(cache, cacheKey) {
  const existing = await cache.match(cacheKey);
  if (existing) return existing;

  let pending = inFlight.get(cacheKey);
  if (!pending) {
    pending = (async () => {
      const response = await fetch(cacheKey, { cache: 'default' });
      if (response.ok && response.status === 200) {
        try {
          await cache.put(cacheKey, response.clone());
        } catch (_) {
          // Storage quota exceeded or unavailable; caller falls back to network.
        }
      }
      return response;
    })().finally(() => {
      inFlight.delete(cacheKey);
    });
    inFlight.set(cacheKey, pending);
  }

  await pending;
  return cache.match(cacheKey);
}

async function buildRangeResponse(cachedResponse, rangeHeader, pathname) {
  const blob = await cachedResponse.blob();
  const total = blob.size;
  const contentType = audioMimeType(pathname, cachedResponse);

  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) {
    return new Response(blob, {
      status: 200,
      statusText: 'OK',
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(total),
        'Accept-Ranges': 'bytes',
      },
    });
  }

  let start;
  let end;
  if (match[1] === '' && match[2] !== '') {
    const suffixLength = Number(match[2]);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` },
      });
    }
    start = Math.max(0, total - suffixLength);
    end = total - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? total - 1 : Math.min(Number(match[2]), total - 1);
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= total ||
    start > end
  ) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${total}` },
    });
  }

  const chunk = blob.slice(start, end + 1);
  return new Response(chunk, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(chunk.size),
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
    },
  });
}

async function handleAudioRequest(request, url) {
  const cacheKey = `${url.origin}${url.pathname}${url.search}`;
  const rangeHeader = request.headers.get('Range');

  try {
    const cache = await caches.open(AUDIO_CACHE);
    const cachedResponse = await ensureCachedAudio(cache, cacheKey);
    if (!cachedResponse) {
      return fetch(request);
    }

    if (rangeHeader) {
      return buildRangeResponse(cachedResponse, rangeHeader, url.pathname);
    }

    const headers = new Headers(cachedResponse.headers);
    headers.set('Content-Type', audioMimeType(url.pathname, cachedResponse));
    headers.set('Accept-Ranges', 'bytes');
    return new Response(cachedResponse.body, {
      status: 200,
      statusText: 'OK',
      headers,
    });
  } catch (_) {
    return fetch(request);
  }
}
