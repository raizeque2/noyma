// Servidor do WhatsApp do Noyma. Precisa ficar ligado 24h (VPS, VM grátis ou PC da loja).
// Lê a fila `messages` no Supabase, envia pelo provedor de cada empresa e trata as respostas.
import http from 'node:http'
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import pino from 'pino'
import { createSupabaseDb } from '../src/data/supabaseDb.js'
import { processQueue, handleInbound } from '../src/core/engine.js'
import { createBaileysConnection } from './baileys.js'
import { createMetaProvider, parseMetaWebhook } from './meta.js'

const env = process.env
const log = pino({ level: env.LOG_LEVEL || 'info' })
const missing = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'PUBLIC_URL'].filter((k) => !env[k])
if (missing.length) {
  log.error(`Faltam variáveis: ${missing.join(', ')}. Copie server/.env.example para server/.env e preencha.`)
  process.exit(1)
}

const sb = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const db = createSupabaseDb(sb)
const SESSIONS = env.SESSIONS_DIR || new URL('./.sessions', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const conns = new Map()
let metaOrgIds = []
// shortcut: uma conta Meta para o servidor todo (META_ORG_ID). Multi-empresa na API oficial = guardar token por empresa no Vault.
const meta = env.META_TOKEN && env.META_PHONE_ID ? createMetaProvider({ token: env.META_TOKEN, phoneId: env.META_PHONE_ID, optinTemplate: env.META_OPTIN_TEMPLATE }) : null

const setStatus = (orgId) => async (s) => {
  const { error } = await sb.from('wa_sessions').upsert({ org_id: orgId, ...s, updated_at: new Date().toISOString() })
  if (error) log.error(error, 'wa_sessions')
  log.info({ orgId, status: s.status }, 'whatsapp')
}

async function syncOrgs() {
  const baileys = await db.select('orgs', { wa_provider: 'baileys' })
  for (const org of baileys) {
    if (conns.has(org.id)) continue
    const c = createBaileysConnection({
      orgId: org.id, dir: SESSIONS, log, onStatus: setStatus(org.id),
      onText: (phone, text) => handleInbound(db, { org_id: org.id, phone, text, baseUrl: env.PUBLIC_URL })
    })
    conns.set(org.id, c)
    c.start().catch((e) => log.error(e, 'falha ao iniciar WhatsApp'))
  }
  for (const [id, c] of conns) {
    if (!baileys.some((o) => o.id === id)) { c.stop(); conns.delete(id); await setStatus(id)({ status: 'stopped', qr: null }) }
  }
  metaOrgIds = meta && env.META_ORG_ID ? (await db.select('orgs', { wa_provider: 'meta_cloud', id: env.META_ORG_ID })).map((o) => o.id) : []
}

const router = {
  async send(m) {
    if (m.org.wa_provider === 'baileys' && conns.has(m.org.id)) return conns.get(m.org.id).send(m)
    if (m.org.wa_provider === 'meta_cloud' && meta && metaOrgIds.includes(m.org.id)) return meta.send(m)
    throw new Error('Provedor desta empresa não está ligado neste servidor')
  }
}

let running = false
async function tick() {
  if (running) return
  running = true
  try {
    const orgIds = [...conns.keys(), ...metaOrgIds]
    if (orgIds.length) {
      const r = await processQueue(db, router, { orgIds, max: 10 })
      if (r.length) log.info({ sent: r.filter((x) => x.ok).length, failed: r.filter((x) => !x.ok).length }, 'fila')
    }
  } catch (e) { log.error(e, 'erro na fila') } finally { running = false }
}

// Webhook da API oficial: verificação (GET) e mensagens recebidas (POST, assinatura conferida).
if (meta) {
  http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x')
    if (req.method === 'GET' && url.pathname === '/meta/webhook') {
      const ok = url.searchParams.get('hub.verify_token') === env.META_VERIFY_TOKEN
      res.writeHead(ok ? 200 : 403).end(ok ? url.searchParams.get('hub.challenge') : 'forbidden')
      return
    }
    if (req.method === 'POST' && url.pathname === '/meta/webhook') {
      const chunks = []
      for await (const c of req) chunks.push(c)
      const raw = Buffer.concat(chunks)
      const sig = String(req.headers['x-hub-signature-256'] || '')
      const expected = 'sha256=' + crypto.createHmac('sha256', env.META_APP_SECRET || '').update(raw).digest('hex')
      if (!env.META_APP_SECRET || sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
        res.writeHead(401).end(); return
      }
      res.writeHead(200).end('ok')
      for (const { phone, text } of parseMetaWebhook(JSON.parse(raw.toString('utf8')))) {
        await handleInbound(db, { org_id: env.META_ORG_ID, phone, text, baseUrl: env.PUBLIC_URL }).catch((e) => log.error(e))
      }
      return
    }
    res.writeHead(404).end()
  }).listen(Number(env.PORT || 8787), () => log.info(`webhook da Meta em :${env.PORT || 8787}/meta/webhook`))
}

await syncOrgs()
setInterval(() => syncOrgs().catch((e) => log.error(e, 'sync')), 60_000)
setInterval(tick, 10_000)
log.info('Servidor do WhatsApp do Noyma rodando')

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { for (const c of conns.values()) c.stop(); process.exit(0) })
