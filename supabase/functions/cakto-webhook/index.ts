// Recebe os eventos da Cakto e libera/retira o plano da empresa.
// Segredo do webhook e mapa oferta→plano ficam no banco (billing_config / billing_offers), lidos com service role.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { billingAction, verifySignature, safeEqual } from './logic.js'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('ok')
  const raw = new Uint8Array(await req.arrayBuffer())
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

  const { data: cfg } = await sb.from('billing_config').select('value').eq('key', 'cakto_webhook_secret').maybeSingle()
  if (!cfg?.value) return new Response('webhook não configurado', { status: 503 })

  let body: any
  try { body = JSON.parse(new TextDecoder().decode(raw)) } catch { return new Response('json inválido', { status: 400 }) }
  const sig = req.headers.get('x-cakto-signature')
  const ok = sig
    ? await verifySignature(raw, req.headers.get('x-cakto-timestamp'), sig, cfg.value)
    : safeEqual(body?.secret ?? '', cfg.value) // entregas antigas sem header
  if (!ok) return new Response('unauthorized', { status: 401 })

  const { data: offers } = await sb.from('billing_offers').select('plan, offer_id')
  const items = Array.isArray(body.data) ? body.data : [body.data]
  for (const data of items) {
    if (!data?.id) continue // checkout_abandonment não tem pedido
    const act = billingAction(body.event, data, offers ?? [])
    const eventId = `${body.event}:${data.id}`
    const { error: dup } = await sb.from('billing_events').insert({ id: eventId, event: body.event, org_id: act?.orgId ?? null, payload: data })
    if (dup) continue // já processado (retentativa da Cakto)
    if (!act) continue
    const q = sb.from('orgs').update(act.patch)
    const { error } = await (act.orgId ? q.eq('id', act.orgId) : q.eq('subscription_ref', act.subscriptionRef))
    if (error) {
      // Libera para reenvio manual pelo painel da Cakto, sem perder o evento.
      await sb.from('billing_events').delete().eq('id', eventId)
      console.error('falha ao aplicar evento', eventId, error.message)
      return new Response('erro ao aplicar', { status: 500 })
    }
  }
  return new Response('ok')
})
