// Provedor OFICIAL (WhatsApp Cloud API da Meta). Sem risco de banimento; paga por conversa.
// Atenção: fora da janela de 24h após o cliente escrever, a Meta só aceita MODELO aprovado.
// O pedido de autorização (1ª mensagem) precisa virar um modelo aprovado: defina META_OPTIN_TEMPLATE.
const GRAPH = 'https://graph.facebook.com/v21.0'

export function createMetaProvider({ token, phoneId, optinTemplate, lang = 'pt_BR' }) {
  async function post(payload) {
    const res = await fetch(`${GRAPH}/${phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', ...payload })
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data?.error?.message || `Meta HTTP ${res.status}`)
    return { id: data?.messages?.[0]?.id }
  }

  return {
    async send({ to, body, buttons, kind }) {
      if (kind === 'optin' && optinTemplate) {
        return post({ to, type: 'template', template: { name: optinTemplate, language: { code: lang } } })
      }
      if (buttons?.length) {
        return post({
          to, type: 'interactive',
          interactive: { type: 'button', body: { text: body.slice(0, 1024) }, action: { buttons: buttons.slice(0, 3).map((b) => ({ type: 'reply', reply: { id: b.id, title: b.title.slice(0, 20) } })) } }
        })
      }
      return post({ to, type: 'text', text: { body, preview_url: true } })
    }
  }
}

/** Extrai (telefone, texto) do webhook da Meta. Inclui resposta de botão. */
export function parseMetaWebhook(payload) {
  const out = []
  for (const entry of payload?.entry || []) {
    for (const ch of entry.changes || []) {
      for (const m of ch.value?.messages || []) {
        const text = m.text?.body || m.interactive?.button_reply?.id || m.button?.payload || m.button?.text || ''
        if (m.from && text) out.push({ phone: m.from, text })
      }
    }
  }
  return out
}
