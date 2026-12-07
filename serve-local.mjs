#!/usr/bin/env node
// Temporary stand-in static server for ollamatr.com while the Spaceship VPS is off.
// Mimics nginx `try_files $uri $uri/index.html =404` + `error_page 404 /404.html`
// and sends the security headers declared in ../vercel.json. No dependencies.
// Usage: PORT=3115 node serve-local.mjs   (binds 127.0.0.1 only; put a Cloudflare Tunnel in front)
import { createServer } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { resolve, extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), 'app', 'dist')
const PORT = Number(process.env.PORT || 3115)
const HOST = process.env.HOST || '127.0.0.1'

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.rss': 'application/rss+xml; charset=utf-8',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.map': 'application/json',
}

const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-DNS-Prefetch-Control': 'off',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=(), browsing-topics=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self'; frame-src 'none'; object-src 'none'; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests",
}

function fileAt(p) {
  try { const s = statSync(p); return s.isFile() ? s : null } catch { return null }
}

function resolveFile(urlPath) {
  let decoded
  try { decoded = decodeURIComponent(urlPath) } catch { return null }
  const safe = normalize(decoded).replace(/^(\.\.[/\\])+/, '')
  const base = join(ROOT, safe)
  if (!base.startsWith(ROOT)) return null
  for (const cand of [base, join(base, 'index.html'), base.replace(/\/$/, '') + '.html']) {
    const s = fileAt(cand)
    if (s) return { path: cand, size: s.size }
  }
  return null
}

createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end()
  }
  const urlPath = (req.url || '/').split('?')[0]
  let hit = resolveFile(urlPath)
  let status = 200
  if (!hit) { hit = resolveFile('/404.html'); status = 404 }
  const ext = extname(hit.path).toLowerCase()
  const headers = { ...SECURITY, 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Content-Length': hit.size }
  headers['Cache-Control'] = urlPath.startsWith('/assets/') && status === 200
    ? 'public, max-age=31536000, immutable'
    : 'public, max-age=0, must-revalidate'
  res.writeHead(status, headers)
  if (req.method === 'HEAD') return res.end()
  createReadStream(hit.path).pipe(res)
}).listen(PORT, HOST, () => console.log(`ollamatr static on http://${HOST}:${PORT} (root ${ROOT})`))
