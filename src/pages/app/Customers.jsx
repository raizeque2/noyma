import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion } from 'motion/react'
import { Search, Download, Users, X, Send, Star } from 'lucide-react'
import { useSession } from '../../session.jsx'
import { useData, Seg, Drawer, Avatar, Moto, StageBadge, Counter, timeAgo, useToast, ease, Empty } from '../../ui/ui.jsx'
import { listCustomers, getCustomer, updateCustomer, sendManual, toCSV, download } from '../../data/api.js'
import { formatPhone, maskPlate } from '../../core/schema.js'

const CONSENT = { opted_in: ['Autorizou', 'green'], pending: ['Aguardando SIM', 'amber'], opted_out: ['Pediu SAIR', 'red'] }

export default function Customers() {
  const s = useSession()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const { data: list } = useData(() => listCustomers(s.orgId), [s.orgId])
  const openId = params.get('c')

  const rows = useMemo(() => (list || []).filter((c) => {
    const t = q.trim().toLowerCase()
    const okQ = !t || [c.name, c.phone, ...c.vehicles.map((v) => v.model + ' ' + v.plate)].some((v) => String(v).toLowerCase().includes(t))
    const okF = filter === 'all' || (filter === 'quote' ? c.pendingQuote : c.consent === filter)
    return okQ && okF
  }), [list, q, filter])

  const all = list || []
  const optedIn = all.filter((c) => c.consent === 'opted_in').length
  const npsAll = all.flatMap((c) => c.nps)

  function exportCsv() {
    download(`clientes-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(rows, [
      { label: 'Nome', get: (c) => c.name }, { label: 'WhatsApp', get: (c) => c.phone },
      { label: 'Autorização', get: (c) => CONSENT[c.consent]?.[0] }, { label: 'Data autorização', get: (c) => c.consent_at || '' },
      { label: 'Motos', get: (c) => c.vehicles.map((v) => `${v.model} ${v.plate}`).join(' | ') },
      { label: 'Qtd OS', get: (c) => c.orders.length }, { label: 'Última OS', get: (c) => c.lastOrderAt || '' },
      { label: 'NPS', get: (c) => c.nps.join(',') }
    ]))
  }

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="row between wrap">
        <div><h1 className="page-title">Clientes</h1><p className="page-sub">Histórico de cada cliente, moto e conversa.</p></div>
        <button className="btn btn-light" onClick={exportCsv}><Download size={16} /> Exportar CSV</button>
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 14 }}>
        {[
          ['Clientes', all.length],
          ['Autorizaram o WhatsApp', all.length ? (optedIn / all.length) * 100 : 0, (v) => Math.round(v) + '%'],
          ['Orçamentos aguardando', all.filter((c) => c.pendingQuote).length],
          ['NPS médio', npsAll.length ? npsAll.reduce((a, b) => a + b, 0) / npsAll.length : 0, (v) => v.toFixed(1).replace('.', ',')]
        ].map(([l, v, f], i) => (
          <motion.div key={l} className="card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, duration: 0.5, ease }}>
            <span className="small muted">{l}</span>
            <div className="kpi-value mono" style={{ marginBottom: 0 }}><Counter value={v} format={f} /></div>
          </motion.div>
        ))}
      </div>

      <div className="row between wrap">
        <div className="row" style={{ flex: '1 1 260px', maxWidth: 380, position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: 16, color: '#999' }} />
          <input className="input" placeholder="Nome, telefone, moto ou placa" value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 42, borderRadius: 999 }} aria-label="Buscar cliente" />
        </div>
        <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
          <Seg value={filter} onChange={setFilter} options={[{ value: 'all', label: 'Todos' }, { value: 'opted_in', label: 'Autorizaram' }, { value: 'pending', label: 'Aguardando' }, { value: 'opted_out', label: 'SAIR' }, { value: 'quote', label: 'Orçamento' }]} />
        </div>
      </div>

      <div className="card" style={{ padding: 8, overflowX: 'auto' }}>
        {list && !rows.length ? <Empty icon={Users} title="Nenhum cliente aqui" text="Os clientes entram sozinhos quando você abre uma OS." /> : (
          <table className="table">
            <thead><tr><th>Cliente</th><th className="hide-sm">WhatsApp</th><th>Moto</th><th>Autorização</th><th className="hide-sm">OS</th><th className="hide-sm">Última visita</th></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="click" onClick={() => setParams({ c: c.id })}>
                  <td><span className="row"><Avatar name={c.name} size="sm" /><b className="small">{c.name}</b>{c.pendingQuote && <span className="badge amber tiny">orçamento</span>}</span></td>
                  <td className="hide-sm muted">{formatPhone(c.phone)}</td>
                  <td className="small">{c.vehicles[0]?.model || '—'}{c.vehicles.length > 1 && <span className="muted"> +{c.vehicles.length - 1}</span>}</td>
                  <td><span className={'badge ' + CONSENT[c.consent]?.[1]}>{CONSENT[c.consent]?.[0]}</span></td>
                  <td className="hide-sm">{c.orders.length}</td>
                  <td className="hide-sm muted">{timeAgo(c.lastOrderAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Drawer open={!!openId} onClose={() => setParams({})}>{openId && <CustomerPanel id={openId} onClose={() => setParams({})} />}</Drawer>
    </div>
  )
}

function CustomerPanel({ id, onClose }) {
  const s = useSession()
  const toast = useToast()
  const { data: c } = useData(() => getCustomer(id), [id])
  const [text, setText] = useState('')
  const [notes, setNotes] = useState(null)
  if (!c) return <div className="skel" style={{ height: 300 }} />

  async function send() {
    if (!text.trim()) return
    await sendManual(s.orgId, c, text.trim())
    setText('')
    toast(c.consent === 'opted_in' ? 'Mensagem na fila' : 'Mensagem aguardando o cliente autorizar')
  }

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="row between"><Avatar name={c.name} /><button className="icon-btn" onClick={onClose} aria-label="Fechar"><X size={18} /></button></div>
      <div>
        <h2 style={{ fontSize: 26 }}>{c.name}</h2>
        <div className="row wrap" style={{ marginTop: 8 }}><span className="small muted">{formatPhone(c.phone)}</span><span className={'badge ' + CONSENT[c.consent]?.[1]}>{CONSENT[c.consent]?.[0]}</span>{c.consent_at && <span className="tiny muted">desde {new Date(c.consent_at).toLocaleDateString('pt-BR')}</span>}</div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
        <div className="card-flat" style={{ padding: 14 }}><div className="tiny muted">OS</div><b style={{ fontSize: 22 }}>{c.orders.length}</b></div>
        <div className="card-flat" style={{ padding: 14 }}><div className="tiny muted">Motos</div><b style={{ fontSize: 22 }}>{c.vehicles.length}</b></div>
        <div className="card-flat" style={{ padding: 14 }}><div className="tiny muted">NPS</div><b style={{ fontSize: 22 }}>{c.nps.length ? <><Star size={14} /> {c.nps.at(-1).score}</> : '—'}</b></div>
      </div>

      <div>
        <b className="small">Motos</b>
        <div className="col" style={{ marginTop: 8 }}>{c.vehicles.map((v) => <div key={v.id} className="card-flat row" style={{ padding: 12 }}><Moto model={v.model} /><div><b className="small">{v.model}</b><div className="tiny muted">{maskPlate(v.plate)}{v.km ? ` · ${v.km.toLocaleString('pt-BR')} km` : ''}</div></div></div>)}</div>
      </div>

      <div>
        <b className="small">Histórico de OS</b>
        <div className="col" style={{ marginTop: 8 }}>
          {[...c.orders].reverse().map((o) => (
            <Link key={o.id} to={`/app/os/${o.id}`} className="card-flat row between" style={{ padding: 12 }}>
              <span><b className="small">OS {o.number}</b><span className="tiny muted" style={{ display: 'block' }}>{o.complaint} · {new Date(o.created_at).toLocaleDateString('pt-BR')}</span></span>
              <StageBadge stage={o.stage} />
            </Link>
          ))}
        </div>
      </div>

      <div className="field"><span>Anotações internas</span>
        <textarea className="textarea" rows={3} value={notes ?? c.notes ?? ''} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes != null && updateCustomer(c.id, { notes }).then(() => toast('Anotação salva'))} placeholder="Preferências, combinados, observações…" />
      </div>

      <div>
        <b className="small">Conversa</b>
        <div className="col" style={{ marginTop: 8, gap: 6, maxHeight: 320, overflow: 'auto', background: '#efeae2', borderRadius: 18, padding: 12 }}>
          {c.messages.map((m) => (
            <div key={m.id} className={'bubble ' + (m.direction === 'in' ? 'them' : 'me')} style={{ opacity: ['blocked', 'discarded'].includes(m.status) ? 0.5 : 1 }}>
              {m.body}<time>{new Date(m.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}{m.direction === 'out' && ` · ${m.status === 'sent' ? '✓✓' : m.status}`}</time>
            </div>
          ))}
          {!c.messages.length && <p className="small muted">Sem mensagens.</p>}
        </div>
        {c.consent !== 'opted_out' ? (
          <div className="row" style={{ marginTop: 10 }}>
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Escrever mensagem…" aria-label="Mensagem" />
            <button className="btn btn-dark btn-icon" onClick={send} aria-label="Enviar"><Send size={16} /></button>
          </div>
        ) : <p className="tiny" style={{ marginTop: 8, color: '#e5484d' }}>O cliente pediu SAIR. Só ele pode voltar, mandando VOLTAR.</p>}
      </div>
    </div>
  )
}
