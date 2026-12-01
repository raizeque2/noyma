// Regras puras do webhook da Cakto (testadas em tests/billing.test.mjs).

const ACTIVATE = new Set(['purchase_approved', 'subscription_renewed', 'subscription_late_recovered', 'subscription_resumed'])
const LATE = new Set(['subscription_late', 'subscription_renewal_refused'])
const END = new Set(['subscription_canceled', 'refund', 'chargeback'])
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * O que fazer com um evento. Devolve null (ignorar) ou
 * { orgId | subscriptionRef, patch } — orgId vem do ?callback= do checkout; renovações casam pela assinatura.
 */
export function billingAction(event, data, offers) {
  const orgId = UUID.test(String(data?.callback || '')) ? data.callback : null
  const subscriptionRef = data?.subscription?.id ? String(data.subscription.id) : null
  if (!orgId && !subscriptionRef) return null
  const target = orgId ? { orgId } : { subscriptionRef }

  if (ACTIVATE.has(event)) {
    const plan = offers.find((o) => o.offer_id === data?.offer?.id)?.plan
    if (!plan) return null
    return { ...target, patch: { plan, subscription_status: 'active', ...(subscriptionRef ? { subscription_ref: subscriptionRef } : {}) } }
  }
  if (LATE.has(event)) return { ...target, patch: { subscription_status: 'late' } }
  if (END.has(event)) return { ...target, patch: { plan: 'free', subscription_status: 'canceled' } }
  return null
}

const TOLERANCE_S = 5 * 60

/** Confere X-Cakto-Signature (v1=HMAC-SHA256 de "timestamp.corpo") com tolerância de 5 min. */
export async function verifySignature(rawBody, timestamp, signature, secret, now = Date.now()) {
  if (!timestamp || !signature || !secret) return false
  if (Math.abs(now / 1000 - Number(timestamp)) > TOLERANCE_S) return false
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const msg = new Uint8Array([...enc.encode(`${timestamp}.`), ...rawBody])
  const hex = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, msg))].map((b) => b.toString(16).padStart(2, '0')).join('')
  const sigs = String(signature).split(',').map((s) => s.trim())
  return sigs.some((s) => safeEqual(s, `v1=${hex}`))
}

export function safeEqual(a, b) {
  a = String(a); b = String(b)
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
