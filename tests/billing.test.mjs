import { test } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { billingAction, verifySignature } from '../supabase/functions/cakto-webhook/logic.js'
import { effectivePlan, trialDaysLeft } from '../src/core/schema.js'
import { holdReason } from '../src/core/engine.js'

const ORG = '11111111-2222-3333-4444-555555555555'
const offers = [{ plan: 'pro', offer_id: 'OFPRO' }, { plan: 'rede', offer_id: 'OFREDE' }]

test('compra aprovada libera o plano da oferta na empresa do callback', () => {
  const a = billingAction('purchase_approved', { id: 'o1', callback: ORG, offer: { id: 'OFREDE' }, subscription: { id: 'S9' } }, offers)
  assert.deepEqual(a, { orgId: ORG, patch: { plan: 'rede', subscription_status: 'active', subscription_ref: 'S9' } })
})

test('renovação sem callback casa pela assinatura; atraso e cancelamento', () => {
  assert.deepEqual(billingAction('subscription_renewed', { id: 'o2', offer: { id: 'OFPRO' }, subscription: { id: 'S9' } }, offers).subscriptionRef, 'S9')
  assert.deepEqual(billingAction('subscription_late', { id: 'o3', subscription: { id: 'S9' } }, offers).patch, { subscription_status: 'late' })
  assert.deepEqual(billingAction('subscription_canceled', { id: 'o4', callback: ORG }, offers).patch, { plan: 'free', subscription_status: 'canceled' })
})

test('ignora evento sem empresa, oferta desconhecida ou callback que não é uuid', () => {
  assert.equal(billingAction('purchase_approved', { id: 'o5', offer: { id: 'OFPRO' } }, offers), null)
  assert.equal(billingAction('purchase_approved', { id: 'o6', callback: ORG, offer: { id: 'OUTRA' } }, offers), null)
  assert.equal(billingAction('purchase_approved', { id: 'o7', callback: "x' or 1=1", offer: { id: 'OFPRO' } }, offers), null)
  assert.equal(billingAction('pix_gerado', { id: 'o8', callback: ORG }, offers), null)
})

test('assinatura HMAC da Cakto: aceita a certa, recusa adulterada e antiga', async () => {
  const secret = 'seg-123', body = new TextEncoder().encode('{"event":"purchase_approved"}'), now = Date.now(), ts = String(Math.floor(now / 1000))
  const sig = 'v1=' + crypto.createHmac('sha256', secret).update(`${ts}.`).update(body).digest('hex')
  assert.equal(await verifySignature(body, ts, sig, secret, now), true)
  assert.equal(await verifySignature(new TextEncoder().encode('{"event":"refund"}'), ts, sig, secret, now), false)
  assert.equal(await verifySignature(body, ts, sig, 'outro', now), false)
  assert.equal(await verifySignature(body, ts, sig, secret, now + 10 * 60e3), false)
})

test('teste de 7 dias: Pro durante o teste, Grátis depois, assinatura vale sempre', () => {
  const now = new Date('2026-12-01T12:00:00Z')
  const trial = { plan: 'free', trial_ends_at: '2026-12-04T12:00:00Z' }
  assert.equal(effectivePlan(trial, now), 'pro')
  assert.equal(trialDaysLeft(trial, now), 3)
  assert.equal(effectivePlan({ plan: 'free', trial_ends_at: '2026-11-30T00:00:00Z' }, now), 'free')
  assert.equal(effectivePlan({ plan: 'rede', trial_ends_at: null }, now), 'rede')
  assert.equal(trialDaysLeft({ plan: 'pro', trial_ends_at: '2026-12-04T12:00:00Z' }, now), null)
  // No teste o limite é o do Pro (300), não o do Grátis (10)
  const msg = { kind: 'update' }, customer = { consent: 'opted_in' }
  const workHour = new Date('2026-12-01T13:00:00Z')
  assert.equal(holdReason({ msg, customer, org: { ...trial, trial_ends_at: '2026-12-04T12:00:00Z' }, sentToday: 50, now: workHour }), null)
  assert.match(holdReason({ msg, customer, org: { plan: 'free' }, sentToday: 50, now: workHour }), /Limite/)
})
