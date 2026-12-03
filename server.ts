import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_COOKIE_NAME = 'km_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

function loadOrCreateSessionKey(): Buffer {
  if (process.env.SESSION_SECRET) {
    return crypto.createHash('sha256').update(process.env.SESSION_SECRET).digest();
  }
  const keyPath = path.join(__dirname, '.session-key');
  try {
    const existing = fs.readFileSync(keyPath, 'utf8').trim();
    if (existing.length >= 64) {
      return Buffer.from(existing, 'hex').subarray(0, 32);
    }
  } catch {
    // Key file not created yet
  }
  const fresh = crypto.randomBytes(32);
  try {
    fs.writeFileSync(keyPath, fresh.toString('hex'), { mode: 0o600 });
  } catch {
    // Read-only filesystem fallback: keep in-memory key for this process
  }
  return fresh;
}

const SESSION_KEY = loadOrCreateSessionKey();

const ALLOWED_JELLYFIN_PREFIXES = [
  '/system/',
  '/users/',
  '/quickconnect/',
  '/shows/',
  '/items/',
  '/genres',
  '/videos/',
  '/sessions/',
  '/audio/',
  '/branding/',
  '/persons/',
  '/studios/',
];

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata.goog',
]);

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function encryptSessionPayload(payload: object): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', SESSION_KEY, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

function decryptSessionPayload(token: string): Record<string, unknown> | null {
  try {
    const raw = Buffer.from(token, 'base64url');
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', SESSION_KEY, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function isRequestSecure(req: express.Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim() === 'https';
  }
  return req.secure;
}

function verifyCsrfAndOrigin(req: express.Request): boolean {
  const xrw = req.headers['x-requested-with'];
  if (xrw !== 'KochappiMovies') return false;

  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.length > 0) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const expectedHost = String(
        req.headers['x-forwarded-host'] || req.headers.host || ''
      )
        .split(',')[0]
        .trim()
        .toLowerCase();
      if (expectedHost && originHost !== expectedHost) {
        return false;
      }
    } catch {
      return false;
    }
  }
  return true;
}

function buildSessionCookieHeader(value: string, secure: boolean, maxAgeSeconds: number): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && parts[2] === 0) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const ipVersion = net.isIP(ip);
  if (ipVersion === 4) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (ipVersion === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (
      lower.startsWith('fe8') ||
      lower.startsWith('fe9') ||
      lower.startsWith('fea') ||
      lower.startsWith('feb')
    ) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      if (net.isIP(mapped) === 4) {
        return isPrivateOrReservedIpv4(mapped);
      }
    }
    return false;
  }
  return true;
}

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64').toString('utf8');
}

async function resolveValidatedUpstream(encodedOrigin: string): Promise<{
  originUrl: URL;
  resolvedAddress: string;
  resolvedFamily: 4 | 6;
}> {
  let raw: string;
  try {
    raw = decodeBase64Url(encodedOrigin);
  } catch {
    throw new Error('Invalid encoded server address.');
  }

  let originUrl: URL;
  try {
    originUrl = new URL(raw);
  } catch {
    throw new Error('Invalid media server URL.');
  }

  if (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS servers are permitted.');
  }

  if (originUrl.username || originUrl.password) {
    throw new Error('Embedded credentials in server URL are not allowed.');
  }

  const hostname = originUrl.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Local or internal hostnames cannot be proxied.');
  }

  const directVersion = net.isIP(hostname);
  if (directVersion === 4 || directVersion === 6) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Private or reserved IP addresses cannot be proxied.');
    }
    return { originUrl, resolvedAddress: hostname, resolvedFamily: directVersion };
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve server hostname.');
  }
  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error('Server resolves to a private or reserved network address.');
    }
  }

  const first = records[0];
  return {
    originUrl,
    resolvedAddress: first.address,
    resolvedFamily: first.family === 6 ? 6 : 4,
  };
}

function isAllowedJellyfinPath(subPath: string): boolean {
  if (!subPath.startsWith('/') || subPath.includes('..') || subPath.includes('\\')) {
    return false;
  }
  const lower = subPath.toLowerCase();
  return ALLOWED_JELLYFIN_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Restore persistent encrypted HttpOnly session across app restarts
  app.get('/api/session', (req, res) => {
    res.setHeader('cache-control', 'no-store');
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (!token) {
      res.json({ session: null });
      return;
    }
    const decoded = decryptSessionPayload(token);
    if (!decoded || typeof decoded.serverUrl !== 'string' || typeof decoded.accessToken !== 'string') {
      res.json({ session: null });
      return;
    }
    res.json({ session: decoded });
  });

  // Persist signed-in session into encrypted HttpOnly cookie (when Remember Me is enabled)
  app.post('/api/session', express.json({ limit: '64kb' }), (req, res) => {
    res.setHeader('cache-control', 'no-store');
    if (!verifyCsrfAndOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    const body = req.body;
    if (
      !body ||
      typeof body !== 'object' ||
      body.mode !== 'live' ||
      typeof body.serverUrl !== 'string' ||
      !/^https?:\/\//i.test(body.serverUrl) ||
      typeof body.userId !== 'string' ||
      typeof body.userName !== 'string' ||
      typeof body.accessToken !== 'string'
    ) {
      res.status(400).json({ error: 'Invalid session payload.' });
      return;
    }

    const sanitizedSession = {
      mode: 'live',
      serverUrl: body.serverUrl,
      useProxy: Boolean(body.useProxy),
      serverName: typeof body.serverName === 'string' ? body.serverName : 'KochappiMovies',
      serverVersion: typeof body.serverVersion === 'string' ? body.serverVersion : '',
      userId: body.userId,
      userName: body.userName,
      userPrimaryImageTag:
        typeof body.userPrimaryImageTag === 'string' ? body.userPrimaryImageTag : undefined,
      accessToken: body.accessToken,
    };

    const encrypted = encryptSessionPayload(sanitizedSession);
    res.setHeader(
      'Set-Cookie',
      buildSessionCookieHeader(encrypted, isRequestSecure(req), SESSION_MAX_AGE_SECONDS)
    );
    res.json({ ok: true });
  });

  // Clear persistent session cookie on sign out
  app.delete('/api/session', (req, res) => {
    res.setHeader('cache-control', 'no-store');
    if (!verifyCsrfAndOrigin(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    res.setHeader('Set-Cookie', buildSessionCookieHeader('', isRequestSecure(req), 0));
    res.json({ ok: true });
  });

  // Path-based HTTPS-to-HTTP media streaming proxy
  // Format: /api/jf/:encodedOrigin/<api-path>?<query>
  app.use(
    '/api/jf/:encodedOrigin',
    express.raw({ type: () => true, limit: '4mb' }),
    async (req, res) => {
      const encodedOrigin = req.params.encodedOrigin;
      if (!encodedOrigin || encodedOrigin.length > 512) {
        res.status(400).json({ error: 'Invalid server identifier.' });
        return;
      }

      const rawSuffix = req.url || '/';
      const qIndex = rawSuffix.indexOf('?');
      const subPath = qIndex >= 0 ? rawSuffix.slice(0, qIndex) : rawSuffix;
      const queryString = qIndex >= 0 ? rawSuffix.slice(qIndex) : '';

      if (!isAllowedJellyfinPath(subPath)) {
        res.status(403).json({ error: 'Requested path is outside allowed API routes.' });
        return;
      }

      let upstream: { originUrl: URL; resolvedAddress: string; resolvedFamily: 4 | 6 };
      try {
        upstream = await resolveValidatedUpstream(encodedOrigin);
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid upstream media server.',
        });
        return;
      }

      const basePath = upstream.originUrl.pathname.replace(/\/+$/, '');
      const targetPath = `${basePath}${subPath}${queryString}`;
      const isHttps = upstream.originUrl.protocol === 'https:';
      const port = upstream.originUrl.port
        ? Number(upstream.originUrl.port)
        : isHttps
          ? 443
          : 80;

      const forwardHeaders: Record<string, string> = {
        host: upstream.originUrl.host,
      };

      const allowedReqHeaders = [
        'authorization',
        'x-emby-authorization',
        'x-mediabrowser-token',
        'content-type',
        'accept',
        'range',
        'if-none-match',
        'if-modified-since',
        'user-agent',
      ];

      for (const key of allowedReqHeaders) {
        const value = req.headers[key];
        if (typeof value === 'string' && value.length > 0) {
          forwardHeaders[key] = value;
        }
      }

      const hasBodyMethod = req.method !== 'GET' && req.method !== 'HEAD';
      const bodyBuffer =
        hasBodyMethod && Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (hasBodyMethod) {
        forwardHeaders['content-length'] = String(bodyBuffer.length);
      }

      const transport = isHttps ? https : http;
      const proxyReq = transport.request(
        {
          hostname: upstream.originUrl.hostname,
          port,
          path: targetPath,
          method: req.method,
          headers: forwardHeaders,
          lookup: (_host, _opts, cb) => {
            cb(null, upstream.resolvedAddress, upstream.resolvedFamily);
          },
          timeout: 30_000,
        },
        (proxyRes) => {
          const statusCode = proxyRes.statusCode ?? 502;
          const allowedResHeaders = [
            'content-type',
            'content-length',
            'content-range',
            'accept-ranges',
            'etag',
            'last-modified',
            'cache-control',
            'content-disposition',
          ];

          res.status(statusCode);
          for (const key of allowedResHeaders) {
            const val = proxyRes.headers[key];
            if (val !== undefined) {
              res.setHeader(key, val);
            }
          }

          const lowerPath = subPath.toLowerCase();
          if (lowerPath.includes('/images/')) {
            if (!proxyRes.headers['cache-control']) {
              res.setHeader('cache-control', 'public, max-age=3600');
            }
          } else if (lowerPath.includes('/authenticate') || lowerPath.includes('/quickconnect')) {
            res.setHeader('cache-control', 'no-store');
          }

          const contentType = String(proxyRes.headers['content-type'] ?? '').toLowerCase();
          const isPlaylist =
            lowerPath.endsWith('.m3u8') ||
            contentType.includes('mpegurl') ||
            contentType.includes('m3u8');

          if (isPlaylist) {
            const chunks: Buffer[] = [];
            proxyRes.on('data', (chunk: Buffer) => chunks.push(chunk));
            proxyRes.on('end', () => {
              const rawText = Buffer.concat(chunks).toString('utf8');
              const rewritten = rawText.replace(
                /^(\/(?:videos|Videos)\/)/gm,
                `/api/jf/${encodedOrigin}$1`
              );
              res.removeHeader('content-length');
              res.setHeader('content-type', 'application/vnd.apple.mpegurl; charset=utf-8');
              res.setHeader('cache-control', 'no-cache');
              res.end(rewritten);
            });
            proxyRes.on('error', () => {
              if (!res.headersSent) res.status(502).end();
            });
            return;
          }

          proxyRes.pipe(res);
        }
      );

      proxyReq.on('timeout', () => {
        proxyReq.destroy(new Error('Upstream server timed out.'));
      });

      proxyReq.on('error', () => {
        if (!res.headersSent) {
          res.status(502).json({ error: 'Unable to reach upstream server.' });
        } else {
          res.end();
        }
      });

      req.on('close', () => {
        if (!res.writableEnded) {
          proxyReq.destroy();
        }
      });

      if (hasBodyMethod && bodyBuffer.length > 0) {
        proxyReq.end(bodyBuffer);
      } else {
        proxyReq.end();
      }
    }
  );

  const isProduction = process.env.NODE_ENV === 'production';

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`KochappiMovies server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start KochappiMovies server:', err);
  process.exit(1);
});
