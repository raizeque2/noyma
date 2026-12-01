// Regras de domínio puras: usadas pelo navegador e pelo servidor do WhatsApp.

export const PLANS = {
  free: { label: 'Grátis', dailyMessages: 10, price: 0, users: 3 },
  pro: { label: 'Pro', dailyMessages: 300, price: 149, users: 15 },
  rede: { label: 'Rede', dailyMessages: 2000, price: 449, users: 100 }
}

export const TRIAL_DAYS = 7
export const TRIAL_PLAN = 'pro'

/** Plano em vigor: o assinado; sem assinatura, o Pro durante o teste; depois, o Grátis. */
export function effectivePlan(org, now = new Date()) {
  if (org?.plan && org.plan !== 'free' && PLANS[org.plan]) return org.plan
  return org?.trial_ends_at && new Date(org.trial_ends_at) > now ? TRIAL_PLAN : 'free'
}

export function trialDaysLeft(org, now = new Date()) {
  if (!org?.trial_ends_at || (org.plan && org.plan !== 'free')) return null
  return Math.max(0, Math.ceil((new Date(org.trial_ends_at) - now) / 864e5))
}

export const ROLES = { owner: 'Dono', admin: 'Admin', consultant: 'Consultor', mechanic: 'Mecânico' }
export const ORG_TYPES = { dealership: 'Concessionária / oficina', protection: 'Proteção veicular' }

// {nome} {moto} {os} {link} {empresa} {nota} {previsao}
export const DEFAULT_STAGES = [
  { key: 'received', label: 'Recebida', color: '#94a3b8', visible: true, auto: true,
    template: 'Olá, {nome}! Sua {moto} chegou na {empresa} (OS {os}). Acompanhe tudo por aqui: {link}' },
  { key: 'diagnosing', label: 'Em diagnóstico', color: '#60a5fa', visible: true, auto: true,
    template: '{nome}, nossa equipe começou o diagnóstico da sua {moto}. {nota}' },
  { key: 'awaiting_approval', label: 'Aguardando aprovação', color: '#f59e0b', visible: true, auto: false,
    template: '{nome}, o orçamento da sua {moto} está pronto. Você pode aprovar direto no link: {link}' },
  { key: 'waiting_parts', label: 'Aguardando peça', color: '#fb923c', visible: true, auto: false,
    template: '{nome}, estamos aguardando uma peça para a sua {moto}. Avisamos assim que chegar. {nota}' },
  { key: 'in_repair', label: 'Em serviço', color: '#a3e635', visible: true, auto: true,
    template: '{nome}, a sua {moto} está em serviço agora. {nota}' },
  { key: 'testing', label: 'Teste e lavagem', color: '#34d399', visible: true, auto: true,
    template: '{nome}, serviço concluído! A {moto} está em teste e lavagem.' },
  { key: 'ready', label: 'Pronta para retirada', color: '#22c55e', visible: true, auto: true,
    template: 'Boa notícia, {nome}! Sua {moto} está pronta para retirada na {empresa}. {link}' },
  { key: 'delivered', label: 'Entregue', color: '#71717a', visible: true, auto: true,
    template: 'Obrigado pela confiança, {nome}! Boa viagem com a sua {moto}.' }
]

export const FINAL_STAGE = 'delivered'
export const TOKEN_GRACE_DAYS = 7

/** Token do link público: 24 bytes aleatórios em base64url (192 bits). Sem fallback inseguro. */
export function generateToken() {
  const bytes = new Uint8Array(24)
  globalThis.crypto.getRandomValues(bytes)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function firstName(full = '') {
  const s = String(full || '').trim()
  return s ? s.split(/\s+/)[0] : 'Cliente'
}

export function maskPlate(plate = '') {
  const raw = String(plate || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (raw.length < 4) return '***'
  return `${raw.slice(0, 3)}-***${raw.slice(-1)}`
}

/** Normaliza para dígitos com DDI 55. Retorna '' se não parecer celular BR válido. */
export function normalizePhone(phone = '') {
  let d = String(phone || '').replace(/\D/g, '')
  if (d.startsWith('55') && d.length >= 12) d = d.slice(2)
  if (d.length !== 10 && d.length !== 11) return ''
  return '55' + d
}

export function formatPhone(p = '') {
  const d = String(p).replace(/\D/g, '').replace(/^55/, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return p
}

export function money(v) {
  return (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function quoteTotal(items = [], onlyApproved = false) {
  return items
    .filter((i) => !onlyApproved || i.approved)
    .reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0)
}

export function validateOrder(o = {}) {
  const errors = {}
  if (!String(o.customer_name || '').trim()) errors.customer_name = 'Informe o nome do cliente'
  if (!normalizePhone(o.customer_phone)) errors.customer_phone = 'WhatsApp inválido (DDD + número)'
  if (!String(o.vehicle_model || '').trim()) errors.vehicle_model = 'Informe o modelo da moto'
  return errors
}
