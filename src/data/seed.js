// Dados 100% fictícios para o modo demonstração.
import { db, dbReady } from './db.js'
import { createOrg, signIn, baseUrl } from './api.js'
import { generateToken } from '../core/schema.js'
import { render, templateVars, OPTIN_TEXT, NPS_TEXT } from '../core/engine.js'

export const DEMO = { email: 'demo@noyma.app', password: 'demo1234' }
const ago = (h) => new Date(Date.now() - h * 36e5).toISOString()

const PEOPLE = [
  ['Marcos Vinícius Lima', '82991110001', 'CG 160 Titan', 'QLE5D42', 'in_repair', 30, 'opted_in'],
  ['Juliana Ferreira', '82991110002', 'Biz 125', 'RGH2B10', 'awaiting_approval', 26, 'opted_in'],
  ['Carlos Alberto Souza', '82991110003', 'NXR 160 Bros', 'PKL9C33', 'waiting_parts', 52, 'opted_in'],
  ['Fernanda Costa', '82991110004', 'PCX 160', 'QWE1F21', 'ready', 20, 'opted_in'],
  ['Roberto Nunes', '82991110005', 'CB 300F Twister', 'RTY4G55', 'diagnosing', 5, 'pending'],
  ['Patrícia Gomes', '82991110006', 'Pop 110i', 'UIO7H88', 'received', 1, 'pending'],
  ['André Oliveira', '82991110007', 'XRE 300 Sahara', 'ASD3J12', 'testing', 28, 'opted_in'],
  ['Luana Martins', '82991110008', 'Elite 125', 'FGH6K90', 'delivered', 70, 'opted_in'],
  ['Thiago Barbosa', '82991110009', 'CG 160 Fan', 'JKL8L47', 'delivered', 120, 'opted_out']
]
const NOTES = {
  diagnosing: 'verificando ruído na suspensão dianteira',
  awaiting_approval: 'kit relação gasto, pastilha no limite',
  waiting_parts: 'aguardando retentor da bengala, chega amanhã',
  in_repair: 'troca de óleo e filtro, regulagem de freio',
  testing: 'rodou 5 km sem ruído',
  ready: 'revisão completa, lavada e conferida'
}

export async function seedDemo() {
  await dbReady
  if ((await db.select('users', { email: DEMO.email })).length) return signIn(DEMO)
  const salt = crypto.randomUUID()
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${DEMO.password}`))
  const pass_hash = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
  const user = await db.insert('users', { email: DEMO.email, name: 'Ryan', salt, pass_hash })

  const org = await createOrg({ name: 'Alagoas Motos', type: 'dealership' }, user)
  await db.update('orgs', org.id, { wa_number: '5582990000000', code: 'ALAG01', trial_ends_at: ago(-24 * 5) })
  const partner = await createOrg({ name: 'Protege Mais (fictícia)', type: 'protection' }, user, 'admin')
  await db.update('orgs', partner.id, { code: 'PROT02', brand_color: '#60a5fa' })
  await db.insert('org_links', { from_org: partner.id, to_org: org.id, status: 'active' })

  const mech = await db.insert('users', { email: 'joao@demo.app', name: 'João Mecânico', salt, pass_hash })
  await db.insert('members', { org_id: org.id, user_id: mech.id, role: 'mechanic', name: 'João Mecânico', email: 'joao@demo.app' })
  await db.insert('members', { org_id: org.id, user_id: crypto.randomUUID(), role: 'consultant', name: 'Paula Consultora', email: 'paula@demo.app' })

  const stages = await db.select('stages', { org_id: org.id })
  const order = stages.sort((a, b) => a.position - b.position).map((s) => s.key)

  for (const [i, [name, phone, model, plate, stageKey, hoursAgo, consent]] of PEOPLE.entries()) {
    const customer = await db.insert('customers', { org_id: org.id, name, phone: '55' + phone, consent, consent_at: consent === 'pending' ? null : ago(hoursAgo - 0.2), consent_source: 'whatsapp', awaiting: consent === 'pending' ? 'optin' : null })
    const vehicle = await db.insert('vehicles', { org_id: org.id, customer_id: customer.id, model, plate, km: 3000 + i * 4100 })
    const delivered = stageKey === 'delivered'
    const os = await db.insert('orders', {
      org_id: org.id, number: String(48210 + i), customer_id: customer.id, vehicle_id: vehicle.id, stage_key: stageKey,
      complaint: ['Revisão de 6.000 km', 'Barulho na corrente', 'Vazamento na bengala', 'Revisão + troca de pneu', 'Ruído na suspensão', 'Não liga de manhã', 'Revisão de 12.000 km', 'Troca de óleo', 'Revisão'][i],
      consultant: 'Paula Consultora', mechanic: i % 2 ? 'João Mecânico' : 'Diego', promised_at: delivered ? null : ago(-24 - i * 6),
      tracking_token: generateToken(), token_revoked: false, token_expires_at: delivered ? ago(-24 * 5) : null, closed_at: delivered ? ago(hoursAgo - 48) : null,
      partner_org_id: i === 2 ? partner.id : null, contact_by: 'self', views: (i * 3) % 7, source: i % 3 ? 'microwork_pdf' : 'manual',
      created_at: ago(hoursAgo), updated_at: ago(Math.max(0.3, hoursAgo / 3))
    })
    customer.awaiting_order_id = os.id
    await db.update('customers', customer.id, { awaiting_order_id: os.id })
    const upto = order.indexOf(stageKey)
    for (let s = 0; s <= upto; s++) {
      const k = order[s]
      if (['awaiting_approval', 'waiting_parts'].includes(k) && k !== stageKey) continue
      await db.insert('order_updates', { org_id: org.id, order_id: os.id, stage_key: k, note: s === 0 ? 'OS aberta' : NOTES[k] || '', photos: [], author: s % 2 ? 'João Mecânico' : 'Paula Consultora', visible: true, created_at: ago(hoursAgo - s * (hoursAgo / (upto + 1))) })
    }
    const vars = templateVars({ org, order: os, customer, vehicle, baseUrl: baseUrl() })
    const msgAt = ago(Math.min(hoursAgo, 9) - 0.1)
    if (consent === 'pending') {
      await db.insert('messages', { org_id: org.id, order_id: os.id, customer_id: customer.id, direction: 'out', kind: 'optin', body: render(OPTIN_TEXT, vars), status: i === 5 ? 'queued' : 'sent', sent_at: i === 5 ? null : msgAt, to_phone: customer.phone, created_at: msgAt })
    } else {
      await db.insert('messages', { org_id: org.id, order_id: os.id, customer_id: customer.id, direction: 'in', kind: 'reply', body: 'SIM', read: true, status: 'received', to_phone: customer.phone, created_at: ago(hoursAgo - 0.2) })
      const st = stages.find((x) => x.key === stageKey)
      const body = render(st.template, { ...vars, nota: NOTES[stageKey] ? NOTES[stageKey][0].toUpperCase() + NOTES[stageKey].slice(1) + '.' : '' })
      const status = consent === 'opted_out' ? 'blocked' : stageKey === 'waiting_parts' ? 'review' : 'sent'
      await db.insert('messages', { org_id: org.id, order_id: os.id, customer_id: customer.id, direction: 'out', kind: 'update', body, status, sent_at: status === 'sent' ? msgAt : null, hold_reason: status === 'blocked' ? 'Cliente pediu para SAIR' : null, to_phone: customer.phone, created_at: msgAt })
    }
    if (stageKey === 'awaiting_approval') {
      await db.insert('quotes', { org_id: org.id, order_id: os.id, status: 'sent', sent_at: ago(3), items: [
        { id: crypto.randomUUID(), desc: 'Kit relação (coroa, pinhão e corrente)', qty: 1, price: 289.9, approved: null },
        { id: crypto.randomUUID(), desc: 'Pastilha de freio dianteira', qty: 1, price: 64.5, approved: null },
        { id: crypto.randomUUID(), desc: 'Mão de obra', qty: 1, price: 120, approved: null }
      ] })
    }
    if (delivered && consent === 'opted_in') {
      await db.insert('messages', { org_id: org.id, order_id: os.id, customer_id: customer.id, direction: 'out', kind: 'nps', body: render(NPS_TEXT, vars), status: 'sent', sent_at: ago(40), to_phone: customer.phone, created_at: ago(40) })
      await db.insert('messages', { org_id: org.id, order_id: os.id, customer_id: customer.id, direction: 'in', kind: 'reply', body: '10', read: true, status: 'received', to_phone: customer.phone, created_at: ago(39) })
      await db.insert('nps', { org_id: org.id, order_id: os.id, customer_id: customer.id, score: 10, created_at: ago(39) })
    }
  }
  // Histórico de NPS para o painel (clientes antigos fictícios)
  for (const [k, score] of [9, 10, 8, 10, 7, 9, 10].entries()) await db.insert('nps', { org_id: org.id, order_id: null, customer_id: null, score, created_at: ago(24 * (k + 2)) })
  // Recebida sem cliente cadastrado (caixa de entrada)
  await db.insert('messages', { org_id: org.id, customer_id: (await db.select('customers', { org_id: org.id }))[0].id, direction: 'in', kind: 'reply', body: 'Bom dia! Que horas fecha hoje?', status: 'received', created_at: ago(0.6), to_phone: '5582991110001' })
  return signIn(DEMO)
}

