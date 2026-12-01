// Operações do domínio. Tudo passa pela interface `db`; só login e link público mudam entre local e Supabase.
import { db, dbReady, isDemo, supabase } from './db.js'
import { TRIAL_DAYS, DEFAULT_STAGES, FINAL_STAGE, TOKEN_GRACE_DAYS, generateToken, normalizePhone, validateOrder, maskPlate, firstName } from '../core/schema.js'
import { enqueue, render, templateVars, OPTIN_TEXT, OPTIN_BUTTONS, NPS_TEXT, processQueue, handleInbound, DEFAULT_WINDOW } from '../core/engine.js'

export const baseUrl = () => window.location.origin
const now = () => new Date().toISOString()

// ================= Login =================
const SESSION = 'noyma.session'
async function hash(pw, salt) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${pw}`))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function currentUser() {
  await dbReady
  if (!isDemo) {
    const { data } = await supabase.auth.getUser()
    const u = data?.user
    return u ? { id: u.id, email: u.email, name: u.user_metadata?.name || u.email } : null
  }
  const id = localStorage.getItem(SESSION)
  const u = id && (await db.get('users', id))
  return u ? { id: u.id, email: u.email, name: u.name } : null
}

export async function signIn({ email, password }) {
  await dbReady
  email = String(email).trim().toLowerCase()
  if (!isDemo) {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw new Error('E-mail ou senha incorretos')
    return currentUser()
  }
  const [u] = await db.select('users', { email })
  if (!u || u.pass_hash !== (await hash(password, u.salt))) throw new Error('E-mail ou senha incorretos')
  localStorage.setItem(SESSION, u.id)
  return { id: u.id, email: u.email, name: u.name }
}

export async function signUp({ name, email, password, company, orgType }) {
  await dbReady
  email = String(email).trim().toLowerCase()
  if (String(password).length < 8) throw new Error('A senha precisa de pelo menos 8 caracteres')
  if (!isDemo) {
    const { error } = await supabase.auth.signUp({ email, password, options: { data: { name } } })
    if (error) throw new Error(error.message)
    const user = await currentUser()
    if (!user) throw new Error('Confirme seu e-mail e depois entre.')
    await createOrg({ name: company, type: orgType }, user)
    return user
  }
  if ((await db.select('users', { email })).length) throw new Error('Já existe uma conta com esse e-mail')
  const salt = crypto.randomUUID()
  const u = await db.insert('users', { email, name, salt, pass_hash: await hash(password, salt) })
  localStorage.setItem(SESSION, u.id)
  await createOrg({ name: company, type: orgType }, u)
  return { id: u.id, email, name }
}

export async function signOut() {
  if (!isDemo) await supabase.auth.signOut()
  localStorage.removeItem(SESSION)
}

export async function memberships(userId) {
  const mem = await db.select('members', { user_id: userId })
  const out = []
  for (const m of mem) {
    const org = await db.get('orgs', m.org_id)
    if (org) out.push({ ...m, org })
  }
  return out
}

const orgCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')

export async function createOrg({ name, type = 'dealership', plan = 'free' }, user, role = 'owner') {
  if (!isDemo) {
    const { data, error } = await supabase.rpc('create_org', { p_name: name, p_type: type })
    if (error) throw new Error(error.message)
    return db.get('orgs', data)
  }
  const org = await db.insert('orgs', {
    name, type, plan, code: orgCode(), wa_provider: 'simulator', wa_number: '',
    trial_ends_at: new Date(Date.now() + TRIAL_DAYS * 864e5).toISOString(), subscription_status: 'none',
    send_window: DEFAULT_WINDOW, brand_color: '#a3e635', webhook_url: ''
  })
  await db.insert('members', { org_id: org.id, user_id: user.id, role, name: user.name, email: user.email })
  await db.insert('stages', DEFAULT_STAGES.map((s, i) => ({ ...s, org_id: org.id, position: i })))
  return org
}

// ================= Leitura =================
export async function listStages(orgId) {
  return (await db.select('stages', { org_id: orgId })).sort((a, b) => a.position - b.position)
}

async function enrich(order) {
  const [customer, vehicle, stages] = await Promise.all([
    db.get('customers', order.customer_id), db.get('vehicles', order.vehicle_id), listStages(order.org_id)
  ])
  const stage = stages.find((s) => s.key === order.stage_key) || stages[0]
  return { ...order, customer, vehicle, stage, stages }
}

export async function listOrders(orgId) {
  const [own, partner] = await Promise.all([db.select('orders', { org_id: orgId }), db.select('orders', { partner_org_id: orgId })])
  const all = [...own, ...partner.filter((p) => !own.some((o) => o.id === p.id))]
  return (await Promise.all(all.map(enrich))).sort((a, b) => (a.updated_at || a.created_at) < (b.updated_at || b.created_at) ? 1 : -1)
}

export async function getOrder(id) {
  const order = await db.get('orders', id)
  if (!order) return null
  const [full, updates, quotes, messages, orgs] = await Promise.all([
    enrich(order),
    db.select('order_updates', { order_id: id }, { order: 'created_at' }),
    db.select('quotes', { order_id: id }, { order: 'created_at' }),
    db.select('messages', { order_id: id }, { order: 'created_at' }),
    Promise.all([db.get('orgs', order.org_id), order.partner_org_id ? db.get('orgs', order.partner_org_id) : null])
  ])
  return { ...full, updates, quote: quotes[0] || null, messages, org: orgs[0], partner: orgs[1] }
}

export async function listCustomers(orgId) {
  const [customers, vehicles, orders, quotes, nps] = await Promise.all([
    db.select('customers', { org_id: orgId }), db.select('vehicles', { org_id: orgId }), db.select('orders', { org_id: orgId }),
    db.select('quotes', { org_id: orgId }), db.select('nps', { org_id: orgId })
  ])
  return customers.map((c) => {
    const os = orders.filter((o) => o.customer_id === c.id)
    return {
      ...c,
      vehicles: vehicles.filter((v) => v.customer_id === c.id),
      orders: os,
      lastOrderAt: os.map((o) => o.created_at).sort().pop() || null,
      pendingQuote: quotes.some((q) => os.some((o) => o.id === q.order_id) && q.status === 'sent'),
      nps: nps.filter((n) => n.customer_id === c.id).map((n) => n.score)
    }
  }).sort((a, b) => ((a.lastOrderAt || '') < (b.lastOrderAt || '') ? 1 : -1))
}

export async function getCustomer(id) {
  const c = await db.get('customers', id)
  if (!c) return null
  const [vehicles, orders, messages, nps] = await Promise.all([
    db.select('vehicles', { customer_id: id }), db.select('orders', { customer_id: id }, { order: 'created_at' }),
    db.select('messages', { customer_id: id }, { order: 'created_at' }), db.select('nps', { customer_id: id })
  ])
  return { ...c, vehicles, orders: await Promise.all(orders.map(enrich)), messages, nps }
}

export const listMessages = (orgId) => db.select('messages', { org_id: orgId }, { order: 'created_at' })

// ================= Clientes =================
async function ensureCustomer(orgId, { name, phone }) {
  if (!isDemo) {
    // RPC: também cria o cliente na empresa parceira (encaminhamento) sem expor a base dela.
    const { data, error } = await supabase.rpc('ensure_customer', { p_org: orgId, p_name: name, p_phone: phone })
    if (error) throw new Error(error.message)
    return data
  }
  const [found] = await db.select('customers', { org_id: orgId, phone })
  if (found) return found.name ? found : db.update('customers', found.id, { name })
  return db.insert('customers', { org_id: orgId, name, phone, consent: 'pending', awaiting: null })
}

export const updateCustomer = (id, patch) => db.update('customers', id, patch)

// Quem fala com o cliente nesta OS: a dona da OS ou a parceira.
async function sender(order) {
  const orgId = order.contact_by === 'partner' && order.partner_org_id ? order.partner_org_id : order.org_id
  const base = await db.get('customers', order.customer_id)
  const customer = orgId === order.org_id ? base : await ensureCustomer(orgId, base)
  return { org: await db.get('orgs', orgId), customer }
}

// ================= OS =================
export async function createOrder(org, form, author) {
  const errors = validateOrder(form)
  if (Object.keys(errors).length) throw Object.assign(new Error('Revise os campos'), { fields: errors })
  const phone = normalizePhone(form.customer_phone)
  const customer = await ensureCustomer(org.id, { name: form.customer_name.trim(), phone })
  if (form.consent_at_desk && customer.consent === 'pending') await db.update('customers', customer.id, { consent_note: 'Autorizou na recepção' })
  const plate = String(form.vehicle_plate || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  let [vehicle] = plate ? await db.select('vehicles', { org_id: org.id, plate }) : []
  if (!vehicle) vehicle = await db.insert('vehicles', { org_id: org.id, customer_id: customer.id, model: form.vehicle_model.trim(), plate, km: Number(form.km) || null })
  const stages = await listStages(org.id)
  const order = await db.insert('orders', {
    org_id: org.id, number: String(form.number || '').trim() || String(Date.now()).slice(-6),
    customer_id: customer.id, vehicle_id: vehicle.id, stage_key: stages[0].key,
    complaint: form.complaint || '', consultant: form.consultant || author.name, mechanic: form.mechanic || '',
    promised_at: form.promised_at || null, tracking_token: generateToken(), token_expires_at: null,
    token_revoked: false, partner_org_id: null, contact_by: 'self', views: 0, source: form.source || 'manual'
  })
  await db.insert('order_updates', { org_id: org.id, order_id: order.id, stage_key: stages[0].key, note: 'OS aberta', photos: [], author: author.name, visible: true })
  const fresh = await db.get('customers', customer.id)
  const vars = templateVars({ org, order, customer: fresh, vehicle, baseUrl: baseUrl() })
  if (fresh.consent === 'opted_in') {
    await enqueue(db, { org_id: org.id, order_id: order.id, customer: fresh, kind: 'update', body: render(stages[0].template, vars) })
  } else if (fresh.consent === 'pending') {
    await enqueue(db, { org_id: org.id, order_id: order.id, customer: fresh, kind: 'optin', body: render(OPTIN_TEXT, vars), buttons: OPTIN_BUTTONS })
  }
  return order
}

/** Muda a etapa. `send`: 'auto' (regra da etapa), 'review' (força revisão) ou 'none'. */
export async function updateStage(orderId, { stageKey, note = '', photos = [], author, send = 'auto' }) {
  const order = await db.get('orders', orderId)
  const stages = await listStages(order.org_id)
  const stage = stages.find((s) => s.key === stageKey)
  if (!stage) throw new Error('Etapa inválida')
  const patch = { stage_key: stageKey }
  if (stageKey === FINAL_STAGE) {
    patch.closed_at = now()
    patch.token_expires_at = new Date(Date.now() + TOKEN_GRACE_DAYS * 864e5).toISOString()
  }
  const updated = await db.update('orders', orderId, patch)
  await db.insert('order_updates', { org_id: order.org_id, order_id: orderId, stage_key: stageKey, note, photos, author: author.name, author_role: author.role, visible: stage.visible })
  if (stage.visible && send !== 'none') {
    const { org, customer } = await sender(updated)
    const vehicle = await db.get('vehicles', order.vehicle_id)
    const vars = templateVars({ org, order: updated, customer, vehicle, note, baseUrl: baseUrl() })
    await enqueue(db, { org_id: org.id, order_id: orderId, customer, kind: 'update', body: render(stage.template, vars), review: send === 'review' || !stage.auto })
    if (stageKey === FINAL_STAGE) await enqueue(db, { org_id: org.id, order_id: orderId, customer, kind: 'nps', body: render(NPS_TEXT, vars) })
  }
  return updated
}

export async function updateOrder(id, patch) { return db.update('orders', id, patch) }

export async function regenerateLink(id) {
  return db.update('orders', id, { tracking_token: generateToken(), token_revoked: false })
}

export async function forwardOrder(orderId, toOrgId) {
  const order = await db.get('orders', orderId)
  const base = await db.get('customers', order.customer_id)
  const customer = await ensureCustomer(toOrgId, base)
  const targetStages = await listStages(toOrgId)
  const stage_key = targetStages.some((s) => s.key === order.stage_key) ? order.stage_key : targetStages[0].key
  const from = await db.get('orgs', order.org_id), to = await db.get('orgs', toOrgId)
  await db.insert('order_updates', { org_id: order.org_id, order_id: orderId, stage_key, note: `OS encaminhada de ${from.name} para ${to.name}`, photos: [], author: from.name, visible: false })
  return db.update('orders', orderId, { org_id: toOrgId, partner_org_id: order.org_id, customer_id: customer.id, stage_key, contact_by: 'self' })
}

// ================= Orçamento =================
export async function saveQuote(order, items, { send = false } = {}) {
  const clean = items.filter((i) => i.desc?.trim()).map((i) => ({ id: i.id || crypto.randomUUID(), desc: i.desc.trim(), qty: Number(i.qty) || 1, price: Number(i.price) || 0, approved: send ? null : i.approved ?? null }))
  const [existing] = await db.select('quotes', { order_id: order.id })
  // Editar sem enviar volta para rascunho: o cliente só vê o que foi enviado de novo.
  const data = { items: clean, status: send ? 'sent' : 'draft', decided_at: null, ...(send ? { sent_at: now() } : {}) }
  const quote = existing ? await db.update('quotes', existing.id, data) : await db.insert('quotes', { org_id: order.org_id, order_id: order.id, ...data })
  if (send) {
    const stages = await listStages(order.org_id)
    if (stages.some((s) => s.key === 'awaiting_approval')) await updateStage(order.id, { stageKey: 'awaiting_approval', note: '', author: { name: 'Sistema' }, send: 'auto' })
  }
  return quote
}

// ================= Mensagens =================
export const approveMessage = (id, body) => db.update('messages', id, { status: 'queued', body, hold_reason: null })
export const discardMessage = (id) => db.update('messages', id, { status: 'discarded' })
export const retryMessage = (id) => db.update('messages', id, { status: 'queued', hold_reason: null })

export async function sendManual(orgId, customer, body, orderId = null) {
  return enqueue(db, { org_id: orgId, order_id: orderId, customer, kind: 'manual', body })
}

// Provedor simulador: só marca como enviado (o cliente "recebe" no simulador da tela de Mensagens).
const simulator = { send: async () => ({ id: 'sim_' + crypto.randomUUID().slice(0, 8) }) }
export async function runSimulator(orgIds) {
  if (!orgIds.length) return []
  return processQueue(db, simulator, { orgIds })
}
export const simulateInbound = (orgId, phone, text) => handleInbound(db, { org_id: orgId, phone, text, baseUrl: baseUrl() })

// ================= Empresa, etapas, equipe, conexões =================
export const updateOrg = (id, patch) => db.update('orgs', id, patch)
export const updateStageDef = (id, patch) => db.update('stages', id, patch)

export async function addStage(orgId, label) {
  const stages = await listStages(orgId)
  const key = 'c_' + crypto.randomUUID().slice(0, 6)
  return db.insert('stages', { org_id: orgId, key, label, color: '#a1a1aa', visible: true, auto: false, template: '{nome}, atualização da sua {moto}: ' + label + '. {nota}', position: stages.length })
}

export async function moveStage(orgId, id, dir) {
  const stages = await listStages(orgId)
  const i = stages.findIndex((s) => s.id === id), j = i + dir
  if (j < 0 || j >= stages.length) return
  await db.update('stages', stages[i].id, { position: j })
  await db.update('stages', stages[j].id, { position: i })
}

export async function deleteStage(orgId, id) {
  const st = await db.get('stages', id)
  const inUse = (await db.select('orders', { org_id: orgId, stage_key: st.key })).length
  if (inUse) throw new Error(`Há ${inUse} OS nesta etapa. Mova-as antes de excluir.`)
  if ((await listStages(orgId)).length <= 2) throw new Error('Mantenha ao menos duas etapas')
  await db.remove('stages', id)
}

export const listMembers = (orgId) => db.select('members', { org_id: orgId })

export async function addMember(orgId, { name, email, role, password }) {
  email = String(email).trim().toLowerCase()
  if (!isDemo) {
    const { error } = await supabase.rpc('add_member_by_email', { p_org: orgId, p_email: email, p_role: role })
    if (error) throw new Error(error.message.includes('not found') ? 'Essa pessoa precisa criar a conta antes' : error.message)
    return
  }
  let [u] = await db.select('users', { email })
  if (!u) {
    if (String(password || '').length < 8) throw new Error('Defina uma senha inicial com 8+ caracteres')
    const salt = crypto.randomUUID()
    u = await db.insert('users', { email, name, salt, pass_hash: await hash(password, salt) })
  }
  if ((await db.select('members', { org_id: orgId, user_id: u.id })).length) throw new Error('Essa pessoa já está na equipe')
  return db.insert('members', { org_id: orgId, user_id: u.id, role, name: name || u.name, email })
}

export const updateMember = (id, patch) => db.update('members', id, patch)
export const removeMember = (id) => db.remove('members', id)

export async function listLinks(orgId) {
  const [a, b] = await Promise.all([db.select('org_links', { from_org: orgId }), db.select('org_links', { to_org: orgId })])
  return Promise.all([...a, ...b].map(async (l) => {
    const otherId = l.from_org === orgId ? l.to_org : l.from_org
    return { ...l, incoming: l.to_org === orgId, other: await db.get('orgs', otherId) }
  }))
}

export async function connectByCode(orgId, code) {
  if (!isDemo) {
    const { error } = await supabase.rpc('request_link', { p_org: orgId, p_code: code.trim().toUpperCase() })
    if (error) throw new Error(error.message.includes('not found') ? 'Código não encontrado' : error.message)
    return
  }
  const [target] = await db.select('orgs', { code: code.trim().toUpperCase() })
  if (!target) throw new Error('Código não encontrado')
  if (target.id === orgId) throw new Error('Esse é o código da sua própria empresa')
  const existing = (await listLinks(orgId)).find((l) => l.other?.id === target.id)
  if (existing) throw new Error('Vocês já estão conectados ou com convite pendente')
  return db.insert('org_links', { from_org: orgId, to_org: target.id, status: 'pending' })
}
export const acceptLink = (id) => db.update('org_links', id, { status: 'active' })
export const removeLink = (id) => db.remove('org_links', id)

// ================= Link público =================
/** Só campos seguros: primeiro nome, placa mascarada, etapas visíveis. */
export async function getTracking(token) {
  if (!isDemo) {
    const { data, error } = await supabase.rpc('public_tracking', { p_token: token })
    if (error) throw new Error(error.message)
    return data
  }
  await dbReady
  const [order] = await db.select('orders', { tracking_token: token })
  if (!order || order.token_revoked) return null
  if (order.token_expires_at && order.token_expires_at < now()) return { expired: true }
  const [org, customer, vehicle, stages, updates, quotes] = await Promise.all([
    db.get('orgs', order.org_id), db.get('customers', order.customer_id), db.get('vehicles', order.vehicle_id),
    listStages(order.org_id), db.select('order_updates', { order_id: order.id, visible: true }, { order: 'created_at', asc: true }),
    db.select('quotes', { order_id: order.id })
  ])
  const q = quotes[0]
  return {
    org: { name: org.name, brand_color: org.brand_color, wa_number: org.wa_number },
    order: { number: order.number, stage_key: order.stage_key, promised_at: order.promised_at, mechanic: order.mechanic, created_at: order.created_at, closed_at: order.closed_at },
    customer: { first_name: firstName(customer.name) },
    vehicle: { model: vehicle.model, plate: maskPlate(vehicle.plate) },
    stages: stages.filter((s) => s.visible).map((s) => ({ key: s.key, label: s.label, color: s.color })),
    updates: updates.map((u) => ({ stage_key: u.stage_key, note: u.note, photos: u.photos, created_at: u.created_at })),
    quote: q && q.status !== 'draft' ? { status: q.status, items: q.items, decided_at: q.decided_at } : null
  }
}

/** Conta uma abertura do link (no Supabase a RPC public_tracking já conta). */
export async function trackView(token) {
  if (!isDemo) return
  const [order] = await db.select('orders', { tracking_token: token })
  if (order) await db.update('orders', order.id, { views: (order.views || 0) + 1 })
}

export async function decideQuote(token, approvedIds) {
  if (!isDemo) {
    const { data, error } = await supabase.rpc('public_decide_quote', { p_token: token, p_approved: approvedIds })
    if (error) throw new Error(error.message)
    return data
  }
  const [order] = await db.select('orders', { tracking_token: token })
  if (!order || order.token_revoked) throw new Error('Link inválido')
  const [q] = await db.select('quotes', { order_id: order.id })
  if (!q || q.status !== 'sent') throw new Error('Este orçamento não está aguardando aprovação')
  const items = q.items.map((i) => ({ ...i, approved: approvedIds.includes(i.id) }))
  const n = items.filter((i) => i.approved).length
  const status = n === 0 ? 'rejected' : n === items.length ? 'approved' : 'partial'
  await db.update('quotes', q.id, { items, status, decided_at: now() })
  const label = { approved: 'aprovou o orçamento', partial: `aprovou ${n} de ${items.length} itens`, rejected: 'recusou o orçamento' }[status]
  await db.insert('order_updates', { org_id: order.org_id, order_id: order.id, stage_key: order.stage_key, note: `Cliente ${label} pelo link`, photos: [], author: 'Cliente', visible: true })
  return { status }
}

// ================= Integração =================
export function toCSV(rows, cols) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  return [cols.map((c) => esc(c.label)).join(';'), ...rows.map((r) => cols.map((c) => esc(c.get(r))).join(';'))].join('\n')
}
export function download(name, text) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

// ================= Painel =================
export const listNps = (orgId) => db.select('nps', { org_id: orgId })

export async function listActivity(orgId, limit = 12) {
  const [ups, orders, customers] = await Promise.all([
    db.select('order_updates', { org_id: orgId }, { order: 'created_at', limit: 40 }),
    db.select('orders', { org_id: orgId }), db.select('customers', { org_id: orgId })
  ])
  return ups.slice(0, limit).map((u) => {
    const o = orders.find((x) => x.id === u.order_id)
    return { ...u, order: o, customer: customers.find((c) => c.id === o?.customer_id) }
  })
}
export const markRead = (id) => db.update('messages', id, { read: true })

// ================= Assinatura (Cakto) =================
/** Link do checkout da Cakto já marcado com a empresa (volta no webhook como `callback`). */
export async function checkoutUrl(plan, orgId) {
  if (isDemo) return null
  const { data } = await supabase.from('billing_offers').select('checkout_url').eq('plan', plan).maybeSingle()
  return data?.checkout_url ? `${data.checkout_url}${data.checkout_url.includes('?') ? '&' : '?'}callback=${encodeURIComponent(orgId)}` : null
}
