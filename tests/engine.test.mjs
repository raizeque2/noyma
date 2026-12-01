import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMemDb } from '../src/data/memdb.js'
import { parseReply, inSendWindow, processQueue, handleInbound, enqueue, render } from '../src/core/engine.js'
import { generateToken, normalizePhone, maskPlate } from '../src/core/schema.js'

// Terça 2026-12-01 10:00 em Maceió (UTC-3) = 13:00Z
const WORK_HOUR = new Date('2026-12-01T13:00:00Z')
const NIGHT = new Date('2026-12-01T23:30:00Z')
const SUNDAY = new Date('2026-12-06T13:00:00Z')

test('parseReply entende SIM, SAIR e nota NPS conforme o contexto', () => {
  assert.equal(parseReply('1', 'optin').type, 'optin')
  assert.equal(parseReply('2', 'optin').type, 'optout')
  assert.equal(parseReply('Sair!', null).type, 'optout')
  assert.equal(parseReply('SIM', null).type, 'optin')
  assert.deepEqual(parseReply('9', 'nps'), { type: 'nps', score: 9 })
  assert.equal(parseReply('2', 'nps').type, 'nps') // "2" na pesquisa é nota, não SAIR
  assert.equal(parseReply('11', 'nps').type, 'text')
  assert.equal(parseReply('que horas fecha?', null).type, 'text')
})

test('janela de envio respeita horário e dia em Maceió', () => {
  assert.equal(inSendWindow(undefined, WORK_HOUR), true)
  assert.equal(inSendWindow(undefined, NIGHT), false)
  assert.equal(inSendWindow(undefined, SUNDAY), false)
})

test('token e utilitários de privacidade', () => {
  const a = generateToken(), b = generateToken()
  assert.equal(a.length, 32)
  assert.notEqual(a, b)
  assert.match(a, /^[A-Za-z0-9_-]+$/)
  assert.equal(normalizePhone('(82) 99123-4567'), '5582991234567')
  assert.equal(normalizePhone('123'), '')
  assert.equal(maskPlate('QLE5D42'), 'QLE-***2')
  assert.equal(render('Oi {nome} . {nota}', { nome: 'Ana', nota: '' }), 'Oi Ana.')
})

async function setup(plan = 'free') {
  const db = createMemDb()
  const org = await db.insert('orgs', { name: 'Oficina Teste', plan })
  const customer = await db.insert('customers', { org_id: org.id, name: 'Ana Souza', phone: '5582900000001', consent: 'pending' })
  const sent = []
  const provider = { send: async (m) => { sent.push(m); return { id: 'x' + sent.length } } }
  return { db, org, customer, sent, provider }
}

test('sem SIM só sai o pedido de autorização; depois do SIM sai o resto', async () => {
  const { db, org, customer, sent, provider } = await setup()
  await enqueue(db, { org_id: org.id, customer, kind: 'optin', body: 'quer receber?' })
  await enqueue(db, { org_id: org.id, customer, kind: 'update', body: 'em serviço' })
  await processQueue(db, provider, { now: WORK_HOUR })
  assert.deepEqual(sent.map((s) => s.body), ['quer receber?'])

  await handleInbound(db, { org_id: org.id, phone: customer.phone, text: '1' })
  await processQueue(db, provider, { now: WORK_HOUR })
  assert.equal(sent.length, 3) // confirmação + atualização retida
  assert.equal((await db.get('customers', customer.id)).consent, 'opted_in')
})

test('SAIR bloqueia tudo que estava na fila e confirma uma vez', async () => {
  const { db, org, customer, sent, provider } = await setup()
  await db.update('customers', customer.id, { consent: 'opted_in' })
  await enqueue(db, { org_id: org.id, customer: { ...customer, consent: 'opted_in' }, kind: 'update', body: 'a' })
  await handleInbound(db, { org_id: org.id, phone: customer.phone, text: 'sair' })
  await processQueue(db, provider, { now: NIGHT }) // confirmação de SAIR ignora horário
  assert.equal(sent.length, 1)
  assert.match(sent[0].body, /não vai mais receber/)
  const msgs = await db.select('messages', { org_id: org.id, kind: 'update' })
  assert.equal(msgs[0].status, 'blocked')
})

test('limite diário do plano grátis (10) e fora do horário ficam na fila', async () => {
  const { db, org, customer, sent, provider } = await setup('free')
  const c = await db.update('customers', customer.id, { consent: 'opted_in' })
  for (let i = 0; i < 12; i++) await enqueue(db, { org_id: org.id, customer: c, kind: 'update', body: 'm' + i })
  await processQueue(db, provider, { now: NIGHT })
  assert.equal(sent.length, 0)
  await processQueue(db, provider, { now: WORK_HOUR })
  assert.equal(sent.length, 10)
  const held = await db.select('messages', { status: 'queued' })
  assert.equal(held.length, 2)
  assert.match(held[0].hold_reason, /Limite/)
})

test('NPS registra a nota', async () => {
  const { db, org, customer } = await setup()
  const c = await db.update('customers', customer.id, { consent: 'opted_in' })
  await enqueue(db, { org_id: org.id, customer: c, order_id: 'os1', kind: 'nps', body: 'nota?' })
  await handleInbound(db, { org_id: org.id, phone: c.phone, text: '10' })
  const [n] = await db.select('nps', { org_id: org.id })
  assert.equal(n.score, 10)
  assert.equal(n.order_id, 'os1')
})
