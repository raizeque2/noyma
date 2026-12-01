// Motor de mensagens: fila, consentimento, horário, limite por plano e respostas do cliente.
// Funciona sobre a interface `db` (local no navegador ou Supabase no servidor).
import { PLANS, firstName } from './schema.js'

// Respostas imediatas a uma mensagem do cliente: ignoram janela e limite (são poucas e esperadas).
const REPLY_KINDS = new Set(['optout_ack', 'system'])
// Pode sair antes do SIM do cliente.
const PRE_CONSENT_KINDS = new Set(['optin', 'optout_ack', 'system'])

export const DEFAULT_WINDOW = { start: '08:00', end: '18:00', days: [1, 2, 3, 4, 5, 6], tz: 'America/Maceio' }

function localParts(date, tz) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false
  })
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]))
  const wd = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[p.weekday]
  return { day: `${p.year}-${p.month}-${p.day}`, minutes: (Number(p.hour) % 24) * 60 + Number(p.minute), wd }
}

const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0) }

export function inSendWindow(win = DEFAULT_WINDOW, date = new Date()) {
  const w = { ...DEFAULT_WINDOW, ...win }
  const { minutes, wd } = localParts(date, w.tz)
  return w.days.includes(wd) && minutes >= toMin(w.start) && minutes < toMin(w.end)
}

export function sameLocalDay(a, b, tz = DEFAULT_WINDOW.tz) {
  return localParts(new Date(a), tz).day === localParts(new Date(b), tz).day
}

const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/[!.?]+$/, '')

/** Interpreta a resposta do cliente. `awaiting`: 'optin' | 'nps' | null. */
export function parseReply(text, awaiting = null) {
  const t = norm(text)
  if (['sair', 'parar', 'pare', 'stop', 'cancelar', 'descadastrar'].includes(t)) return { type: 'optout' }
  if (awaiting === 'nps' && /^\d{1,2}$/.test(t) && Number(t) <= 10) return { type: 'nps', score: Number(t) }
  if (awaiting === 'optin' && t === '2') return { type: 'optout' }
  if (['sim', 's', 'quero', 'voltar', 'aceito', 'pode'].includes(t) || (awaiting === 'optin' && t === '1')) return { type: 'optin' }
  return { type: 'text' }
}

export function render(tpl, vars) {
  return String(tpl || '')
    .replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '').toString())
    .replace(/[ \t]+/g, ' ')
    .replace(/ ([.,!?])/g, '$1')
    .trim()
}

export function templateVars({ org, order, customer, vehicle, note = '', baseUrl = '' }) {
  return {
    nome: firstName(customer?.name),
    moto: vehicle?.model || 'moto',
    os: order?.number || '',
    link: order?.tracking_token ? `${baseUrl}/r/${order.tracking_token}` : '',
    empresa: org?.name || '',
    nota: note ? cleanNote(note) : '',
    previsao: order?.promised_at ? new Date(order.promised_at).toLocaleDateString('pt-BR') : ''
  }
}

/** Deixa a nota do mecânico apresentável ao cliente (sem IA paga): frase com maiúscula e ponto. */
export function cleanNote(note) {
  let s = String(note || '').replace(/\s+/g, ' ').trim()
  if (!s) return ''
  s = s[0].toUpperCase() + s.slice(1)
  return /[.!?]$/.test(s) ? s : s + '.'
}

export const OPTIN_TEXT = 'Olá, {nome}! Aqui é a {empresa}. Recebemos sua {moto} (OS {os}).\n\nQuer receber as atualizações do serviço por aqui?\n1 - SIM, quero receber\n2 - SAIR\n\nAcompanhe também pelo link: {link}'
export const OPTIN_BUTTONS = [{ id: '1', title: 'Sim, quero' }, { id: '2', title: 'Sair' }]
export const NPS_TEXT = '{nome}, de 0 a 10, quanto você recomendaria a {empresa} para um amigo? Responda só com o número.'

/** Coloca uma mensagem na fila já com o status certo. */
export async function enqueue(db, { org_id, order_id = null, customer, kind, body, review = false, buttons = null }) {
  let status = review ? 'review' : 'queued'
  let hold_reason = null
  if (customer?.consent === 'opted_out' && kind !== 'optout_ack') { status = 'blocked'; hold_reason = 'Cliente pediu para SAIR' }
  const awaiting = kind === 'optin' ? 'optin' : kind === 'nps' ? 'nps' : null
  if (awaiting && status !== 'blocked' && customer) await db.update('customers', customer.id, { awaiting, awaiting_order_id: order_id })
  return db.insert('messages', {
    org_id, order_id, customer_id: customer?.id ?? null, direction: 'out', kind, body,
    buttons, status, hold_reason, to_phone: customer?.phone ?? null
  })
}

/** Motivo para não enviar agora, ou null se pode enviar. */
export function holdReason({ msg, customer, org, sentToday, now = new Date() }) {
  if (!customer) return 'Cliente não encontrado'
  if (customer.consent === 'opted_out' && msg.kind !== 'optout_ack') return 'Cliente pediu para SAIR'
  if (customer.consent !== 'opted_in' && !PRE_CONSENT_KINDS.has(msg.kind)) return 'Aguardando o cliente autorizar (SIM)'
  if (REPLY_KINDS.has(msg.kind)) return null
  const limit = PLANS[org?.plan]?.dailyMessages ?? PLANS.free.dailyMessages
  if (sentToday >= limit) return `Limite do plano atingido hoje (${limit} mensagens)`
  if (!inSendWindow(org?.send_window, now)) return 'Fora do horário de envio'
  return null
}

/**
 * Envia o que estiver liberado na fila. `provider.send({to, body, buttons})` → {id}.
 * `orgIds` restringe às empresas atendidas por este provedor.
 */
export async function processQueue(db, provider, { orgIds = null, now = new Date(), max = 20 } = {}) {
  const queued = (await db.select('messages', { status: 'queued' }, { order: 'created_at', asc: true }))
    .filter((m) => !orgIds || orgIds.includes(m.org_id))
  const results = []
  const sentCount = {}
  for (const msg of queued.slice(0, max)) {
    const org = await db.get('orgs', msg.org_id)
    const customer = msg.customer_id ? await db.get('customers', msg.customer_id) : null
    const tz = org?.send_window?.tz || DEFAULT_WINDOW.tz
    if (sentCount[msg.org_id] === undefined) {
      const sent = await db.select('messages', { org_id: msg.org_id, status: 'sent' })
      sentCount[msg.org_id] = sent.filter((m) => m.sent_at && sameLocalDay(m.sent_at, now, tz) && !REPLY_KINDS.has(m.kind)).length
    }
    const reason = holdReason({ msg, customer, org, sentToday: sentCount[msg.org_id], now })
    if (reason === 'Cliente pediu para SAIR' || reason === 'Cliente não encontrado') {
      await db.update('messages', msg.id, { status: 'blocked', hold_reason: reason })
      continue
    }
    if (reason) {
      if (msg.hold_reason !== reason) await db.update('messages', msg.id, { hold_reason: reason })
      continue
    }
    try {
      const r = await provider.send({ to: msg.to_phone || customer.phone, body: msg.body, buttons: msg.buttons, kind: msg.kind, org })
      await db.update('messages', msg.id, { status: 'sent', sent_at: now.toISOString(), provider_id: r?.id ?? null, hold_reason: null })
      if (!REPLY_KINDS.has(msg.kind)) sentCount[msg.org_id]++
      results.push({ id: msg.id, ok: true })
    } catch (e) {
      await db.update('messages', msg.id, { status: 'failed', hold_reason: String(e?.message || e).slice(0, 200) })
      results.push({ id: msg.id, ok: false })
    }
  }
  return results
}

/** Trata uma mensagem recebida do cliente. */
export async function handleInbound(db, { org_id, phone, text, baseUrl = '' }) {
  const org = await db.get('orgs', org_id)
  const [customer] = await db.select('customers', { org_id, phone })
  const reply = customer ? parseReply(text, customer.awaiting) : { type: 'unknown' }
  // Respostas tratadas pelo sistema (SIM/SAIR/nota) já entram lidas; o resto vai para a caixa da equipe.
  await db.insert('messages', {
    org_id, customer_id: customer?.id ?? null, order_id: customer?.awaiting_order_id ?? null,
    direction: 'in', kind: 'reply', body: String(text).slice(0, 2000), status: 'received', to_phone: phone,
    read: !['text', 'unknown'].includes(reply.type)
  })
  if (!customer) return reply

  const vars = { nome: firstName(customer.name), empresa: org?.name || '' }
  const now = new Date().toISOString()

  if (reply.type === 'optout') {
    const c = await db.update('customers', customer.id, { consent: 'opted_out', consent_at: now, consent_source: 'whatsapp', awaiting: null })
    await enqueue(db, { org_id, customer: c, kind: 'optout_ack', body: render('Pronto, {nome}. Você não vai mais receber mensagens automáticas da {empresa}. Se mudar de ideia, mande VOLTAR.', vars) })
  } else if (reply.type === 'optin') {
    const c = await db.update('customers', customer.id, { consent: 'opted_in', consent_at: now, consent_source: 'whatsapp', awaiting: null })
    const order = customer.awaiting_order_id ? await db.get('orders', customer.awaiting_order_id) : null
    const link = order?.tracking_token ? ` Link do rastreio: ${baseUrl}/r/${order.tracking_token}` : ''
    await enqueue(db, { org_id, customer: c, order_id: order?.id ?? null, kind: 'system', body: render('Combinado, {nome}! Você vai receber cada etapa por aqui. Para parar, é só mandar SAIR.', vars) + link })
  } else if (reply.type === 'nps') {
    await db.insert('nps', { org_id, order_id: customer.awaiting_order_id, customer_id: customer.id, score: reply.score })
    const c = await db.update('customers', customer.id, { awaiting: null })
    await enqueue(db, { org_id, customer: c, order_id: customer.awaiting_order_id, kind: 'system', body: render('Obrigado pela nota, {nome}! Ela ajuda muito a {empresa} a melhorar.', vars) })
  }
  return reply
}
