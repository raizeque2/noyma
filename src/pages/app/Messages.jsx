import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Trash2, RotateCcw, Send, ShieldAlert, Inbox, ChevronLeft } from 'lucide-react'
import { useSession } from '../../session.jsx'
import { useData, Seg, useToast, timeAgo, spring, Empty, Avatar } from '../../ui/ui.jsx'
import { listMessages, listCustomers, approveMessage, discardMessage, retryMessage, simulateInbound, markRead } from '../../data/api.js'
import { sameLocalDay } from '../../core/engine.js'
import { PLANS, formatPhone } from '../../core/schema.js'

const TABS = [
  { value: 'review', label: 'Para revisar' },
  { value: 'queue', label: 'Na fila' },
  { value: 'sent', label: 'Enviadas' },
  { value: 'recebidas', label: 'Recebidas' }
]

export default function Messages() {
  const s = useSession()
  const [params, setParams] = useSearchParams()
  const tab = params.get('aba') || 'review'
  const { data } = useData(async () => {
    const [msgs, customers] = await Promise.all([listMessages(s.orgId), listCustomers(s.orgId)])
    return { msgs, customers }
  }, [s.orgId])
  const msgs = data?.msgs || []
  const byId = useMemo(() => Object.fromEntries((data?.customers || []).map((c) => [c.id, c])), [data])

  const lists = {
    review: msgs.filter((m) => m.status === 'review'),
    queue: msgs.filter((m) => ['queued', 'failed'].includes(m.status)),
    sent: msgs.filter((m) => m.direction === 'out' && ['sent', 'blocked'].includes(m.status)),
    recebidas: msgs.filter((m) => m.direction === 'in')
  }
  const limit = PLANS[s.org.plan]?.dailyMessages || 10
  const today = msgs.filter((m) => m.status === 'sent' && m.sent_at && sameLocalDay(m.sent_at, new Date()) && !['optout_ack', 'system'].includes(m.kind)).length

  // Ao abrir "Recebidas", marca como lidas.
  useEffect(() => {
    if (tab !== 'recebidas') return
    lists.recebidas.filter((m) => !m.read).forEach((m) => markRead(m.id))
  }, [tab, lists.recebidas.length]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="row between wrap">
        <div><h1 className="page-title">Mensagens</h1><p className="page-sub">Tudo que sai e chega pelo WhatsApp.</p></div>
        <div className="card row" style={{ padding: '12px 18px', minWidth: 260 }}>
          <div className="grow">
            <div className="row between small"><span className="muted">Hoje</span><b className="mono">{today} / {limit}</b></div>
            <div className={'meter' + (today >= limit ? ' full' : today / limit > 0.75 ? ' warn' : '')} style={{ marginTop: 8 }}><i style={{ width: `${Math.min(100, (today / limit) * 100)}%` }} /></div>
          </div>
        </div>
      </div>

      <div className="notice">
        <ShieldAlert size={18} style={{ flex: 'none', marginTop: 1 }} />
        <span>Use um <b>chip dedicado</b> só para a oficina ou a <b>API oficial da Meta</b>. A conexão não oficial pode ter o número banido pelo WhatsApp, principalmente com muitos envios. O Noyma só envia para quem respondeu SIM, respeita SAIR, horário comercial e o limite do plano.</span>
      </div>

      <div className="msg-layout">
        <div className="col" style={{ gap: 14, minWidth: 0 }}>
          <div style={{ overflowX: 'auto' }}>
            <Seg value={tab} onChange={(v) => setParams({ aba: v })} options={TABS.map((t) => ({ ...t, label: `${t.label}${lists[t.value].length ? ` · ${lists[t.value].length}` : ''}` }))} />
          </div>
          <AnimatePresence>
            {lists[tab].map((m) => <MessageRow key={m.id} m={m} customer={byId[m.customer_id]} tab={tab} />)}
          </AnimatePresence>
          {data && !lists[tab].length && <div className="card"><Empty icon={Inbox} title="Nada por aqui" text={tab === 'review' ? 'Mensagens de etapas marcadas para revisão aparecem aqui.' : 'Nenhuma mensagem nesta aba.'} /></div>}
        </div>
        {s.org.wa_provider === 'simulator' && <Simulator customers={data?.customers || []} msgs={msgs} />}
      </div>
    </div>
  )
}

function MessageRow({ m, customer, tab }) {
  const toast = useToast()
  const [body, setBody] = useState(m.body)
  const status = { review: 'amber', queued: '', failed: 'red', sent: 'green', blocked: 'red', received: 'blue' }[m.status]
  const statusLabel = { review: 'Para revisar', queued: 'Na fila', failed: 'Falhou', sent: 'Enviada', blocked: 'Bloqueada', received: m.read ? 'Lida' : 'Nova' }[m.status]
  return (
    <motion.div layout className="card" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }} transition={spring}>
      <div className="row between wrap">
        <span className="row"><Avatar name={customer?.name || '?'} size="sm" /><span><b className="small">{customer?.name || formatPhone(m.to_phone)}</b><span className="tiny muted" style={{ display: 'block' }}>{m.direction === 'in' ? 'respondeu' : { optin: 'pedido de autorização', update: 'atualização de etapa', nps: 'pesquisa NPS', manual: 'mensagem manual', system: 'confirmação', optout_ack: 'confirmação de SAIR' }[m.kind] || m.kind} · {timeAgo(m.sent_at || m.created_at)}</span></span></span>
        <span className={'badge ' + status}>{statusLabel}</span>
      </div>
      {tab === 'review'
        ? <textarea className="textarea" style={{ marginTop: 12 }} value={body} onChange={(e) => setBody(e.target.value)} rows={3} aria-label="Texto da mensagem" />
        : <p className="small" style={{ marginTop: 10, whiteSpace: 'pre-wrap', lineHeight: 1.5, color: '#333' }}>{m.body}</p>}
      {m.hold_reason && m.status !== 'sent' && <p className="tiny" style={{ marginTop: 6, color: '#b45309' }}>{m.hold_reason}</p>}
      <div className="row" style={{ marginTop: 12, justifyContent: 'flex-end' }}>
        {m.order_id && <Link to={`/app/os/${m.order_id}`} className="btn btn-ghost btn-sm">Ver OS</Link>}
        {customer && m.direction === 'in' && <Link to={`/app/clientes?c=${customer.id}`} className="btn btn-light btn-sm">Responder</Link>}
        {tab === 'review' && (<>
          <button className="btn btn-light btn-sm" onClick={async () => { await discardMessage(m.id); toast('Mensagem descartada') }}><Trash2 size={14} /> Descartar</button>
          <button className="btn btn-dark btn-sm" onClick={async () => { await approveMessage(m.id, body.trim()); toast('Aprovada. Vai para a fila de envio.') }}><Check size={14} /> Aprovar e enviar</button>
        </>)}
        {m.status === 'failed' && <button className="btn btn-light btn-sm" onClick={() => retryMessage(m.id)}><RotateCcw size={14} /> Tentar de novo</button>}
      </div>
    </motion.div>
  )
}

/** Celular do cliente: responde como ele para testar SIM, SAIR e NPS sem WhatsApp real. */
function Simulator({ customers, msgs }) {
  const s = useSession()
  const toast = useToast()
  const [cid, setCid] = useState(null)
  const [text, setText] = useState('')
  const body = useRef(null)
  const withMsgs = customers.filter((c) => msgs.some((m) => m.customer_id === c.id))
  const c = customers.find((x) => x.id === cid) || withMsgs[0]
  const thread = msgs.filter((m) => m.customer_id === c?.id && (m.direction === 'in' || m.status === 'sent')).slice().reverse()
  useEffect(() => { body.current?.scrollTo({ top: 1e6, behavior: 'smooth' }) }, [thread.length, c?.id])

  async function reply(t) {
    if (!t.trim() || !c) return
    const r = await simulateInbound(s.orgId, c.phone, t.trim())
    setText('')
    if (r.type === 'optin') toast(`${c.name.split(' ')[0]} autorizou o WhatsApp`)
    if (r.type === 'optout') toast(`${c.name.split(' ')[0]} pediu SAIR`, 'error')
    if (r.type === 'nps') toast(`Nota ${r.score} registrada`)
  }

  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="row between"><b className="small">Simulador do cliente</b><span className="badge amber">teste</span></div>
      <select className="input select" value={c?.id || ''} onChange={(e) => setCid(e.target.value)} aria-label="Cliente simulado">
        {withMsgs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
      <div className="phone">
        <div className="phone-screen">
          <div className="phone-head"><ChevronLeft size={18} /><span className="avatar sm" style={{ background: s.org.brand_color }}>{s.org.name[0]}</span><div><b className="small">{s.org.name}</b><div className="tiny muted">conta comercial</div></div></div>
          <div className="phone-body" ref={body}>
            <AnimatePresence initial={false}>
              {thread.map((m) => (
                <motion.div key={m.id} className={'bubble ' + (m.direction === 'in' ? 'me' : 'them')} initial={{ opacity: 0, y: 10, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={spring}>
                  {m.body}
                  {m.kind === 'optin' && c?.awaiting === 'optin' && <div className="wa-btns"><button onClick={() => reply('1')}>Sim, quero</button><button onClick={() => reply('2')}>Sair</button></div>}
                  {m.kind === 'nps' && c?.awaiting === 'nps' && (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 4, marginTop: 6 }}>
                      {Array.from({ length: 11 }, (_, n) => <button key={n} onClick={() => reply(String(n))} style={{ border: 0, background: '#f0f2f5', borderRadius: 8, padding: '6px 0', cursor: 'pointer', fontWeight: 600 }}>{n}</button>)}
                    </div>
                  )}
                  <time>{new Date(m.sent_at || m.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time>
                </motion.div>
              ))}
            </AnimatePresence>
            {!thread.length && <p className="tiny muted" style={{ textAlign: 'center', marginTop: 20 }}>Nenhuma mensagem entregue ainda.</p>}
          </div>
          <form className="phone-input" onSubmit={(e) => { e.preventDefault(); reply(text) }}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Responder como cliente" aria-label="Resposta do cliente" />
            <button aria-label="Enviar"><Send size={16} /></button>
          </form>
        </div>
      </div>
      <p className="tiny muted" style={{ textAlign: 'center' }}>Teste: SIM, SAIR, VOLTAR ou uma nota de 0 a 10.</p>
    </div>
  )
}
