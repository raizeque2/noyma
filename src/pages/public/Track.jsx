import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { MessageCircle, Check, ShieldCheck, Clock, Wrench, PackageCheck } from 'lucide-react'
import { useData, GlassWave, Moto, timeAgo, ease, spring, useToast } from '../../ui/ui.jsx'
import { getTracking, decideQuote, trackView } from '../../data/api.js'
import { money } from '../../core/schema.js'

export default function Track() {
  const { token } = useParams()
  const { data, loading } = useData(() => getTracking(token), [token])
  const [photo, setPhoto] = useState(null)
  useEffect(() => { trackView(token).catch(() => {}) }, [token])

  if (loading && !data) return <div className="track"><div className="skel" style={{ height: 420, borderRadius: 30 }} /></div>
  if (!data || data.expired) {
    return (
      <div className="track" style={{ display: 'grid', placeItems: 'center', minHeight: '100dvh', textAlign: 'center' }}>
        <div>
          <PackageCheck size={42} />
          <h1 style={{ fontSize: 28, marginTop: 14 }}>{data?.expired ? 'Atendimento finalizado' : 'Link indisponível'}</h1>
          <p className="muted" style={{ marginTop: 8 }}>{data?.expired ? 'Este rastreio já foi encerrado. Obrigado pela confiança!' : 'Este link não existe ou foi revogado pela oficina.'}</p>
        </div>
      </div>
    )
  }

  const { org, order, customer, vehicle, stages, updates, quote } = data
  const idx = Math.max(0, stages.findIndex((s) => s.key === order.stage_key))
  const current = stages[idx]
  const done = order.stage_key === 'delivered'
  const lastAt = updates.at(-1)?.created_at

  return (
    <div className="track">
      <header className="row between" style={{ marginBottom: 18 }}>
        <div className="row"><span className="avatar sm" style={{ background: org.brand_color || '#a3e635' }}>{org.name[0]}</span><b>{org.name}</b></div>
        <span className="tag">OS {order.number}</span>
      </header>

      <motion.section className="track-hero" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease }}>
        <GlassWave style={{ inset: 0, opacity: 0.9 }} />
        <div style={{ position: 'relative' }}>
          <p style={{ opacity: 0.8 }}>Olá, {customer.first_name} 👋</p>
          <h1 style={{ fontSize: 'clamp(34px, 8vw, 52px)', marginTop: 8 }}>{current?.label}</h1>
          <p style={{ opacity: 0.75, marginTop: 8 }}>{vehicle.model} · {vehicle.plate}</p>
          <div className="row wrap" style={{ marginTop: 18, gap: 8 }}>
            {lastAt && <span className="badge" style={{ background: 'rgba(255,255,255,.16)', color: '#fff' }}><Clock size={12} /> Atualizado {timeAgo(lastAt)}</span>}
            {order.promised_at && !done && <span className="badge" style={{ background: 'rgba(255,255,255,.16)', color: '#fff' }}>Previsão: {new Date(order.promised_at).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>}
          </div>
        </div>
        <Moto model={vehicle.model} className="track-moto" />
      </motion.section>

      <section className="card" style={{ marginTop: 16 }}>
        <div className="track-steps">
          {stages.map((s, i) => (
            <div key={s.key} className={'track-step' + (i < idx ? ' done' : i === idx ? ' now' : '')}>
              <motion.i initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2 + i * 0.07, ...spring }}>{i < idx ? <Check size={12} /> : null}</motion.i>
              <span>{s.label}</span>
            </div>
          ))}
        </div>
      </section>

      {quote && <QuoteBox token={token} quote={quote} />}

      <section className="card" style={{ marginTop: 16 }}>
        <div className="card-title">Linha do tempo</div>
        <div className="timeline" style={{ marginTop: 18 }}>
          {[...updates].reverse().map((u, i) => (
            <motion.div key={i} className={'tl-item ' + (i === 0 ? 'current' : 'done')} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.05 }}>
              <i className="tl-dot" />
              <b style={{ fontSize: 14.5 }}>{stages.find((s) => s.key === u.stage_key)?.label || 'Atualização'}</b>
              <span className="tiny muted" style={{ marginLeft: 8 }}>{new Date(u.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
              {u.note && u.note !== 'OS aberta' && <p className="small" style={{ marginTop: 4, color: '#444' }}>{u.note}</p>}
              {!!u.photos?.length && <div className="photos">{u.photos.map((p) => <img key={p} src={p} alt="Foto do serviço" onClick={() => setPhoto(p)} />)}</div>}
            </motion.div>
          ))}
        </div>
      </section>

      {order.mechanic && (
        <section className="card row" style={{ marginTop: 16 }}>
          <span className="avatar" style={{ background: '#111', color: '#fff' }}><Wrench size={16} /></span>
          <div><b className="small">Mecânico responsável</b><p className="small muted">{order.mechanic}</p></div>
        </section>
      )}

      {org.wa_number && (
        <a className="btn btn-dark btn-lg" style={{ width: '100%', marginTop: 18 }} href={`https://wa.me/${org.wa_number}?text=${encodeURIComponent(`Olá! Sobre a OS ${order.number}`)}`} target="_blank" rel="noreferrer">
          <MessageCircle size={18} /> Falar com a oficina
        </a>
      )}
      <p className="tiny muted" style={{ textAlign: 'center', marginTop: 22 }}><ShieldCheck size={12} style={{ verticalAlign: -2 }} /> Página privada desta OS. Rastreio por <b>Noyma</b></p>

      <AnimatePresence>
        {photo && (
          <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPhoto(null)}>
            <motion.img src={photo} alt="" style={{ maxHeight: '88dvh', borderRadius: 20 }} initial={{ scale: 0.9 }} animate={{ scale: 1 }} transition={spring} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function QuoteBox({ token, quote }) {
  const toast = useToast()
  const open = quote.status === 'sent'
  const [sel, setSel] = useState(() => quote.items.map((i) => i.id))
  const [busy, setBusy] = useState(false)
  const total = quote.items.filter((i) => (open ? sel.includes(i.id) : i.approved)).reduce((s, i) => s + i.qty * i.price, 0)
  const toggle = (id) => setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))

  async function decide(ids) {
    setBusy(true)
    try { await decideQuote(token, ids); toast(ids.length ? 'Obrigado! A oficina já foi avisada.' : 'Recusa registrada. A oficina foi avisada.') }
    catch (e) { toast(e.message, 'error') } finally { setBusy(false) }
  }

  const label = { approved: 'Você aprovou este orçamento', partial: 'Você aprovou parte do orçamento', rejected: 'Você recusou o orçamento' }[quote.status]
  return (
    <motion.section className="card" style={{ marginTop: 16, border: open ? '2px solid #111' : undefined }} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.6, ease }}>
      <div className="row between"><div className="card-title">Orçamento</div>{open ? <span className="badge amber">Aguardando você</span> : <span className="badge green">{label}</span>}</div>
      {open && <p className="small muted" style={{ marginTop: 4 }}>Toque para marcar ou desmarcar cada item.</p>}
      <div className="col" style={{ marginTop: 14, gap: 8 }}>
        {quote.items.map((i) => {
          const on = open ? sel.includes(i.id) : i.approved
          return (
            <button key={i.id} disabled={!open} onClick={() => toggle(i.id)} className="card-flat row between" style={{ padding: 14, cursor: open ? 'pointer' : 'default', textAlign: 'left', opacity: on ? 1 : 0.5, transition: 'opacity .2s' }}>
              <span className="row small"><motion.span animate={{ scale: on ? 1 : 0.85, background: on ? '#111' : '#fff' }} style={{ width: 22, height: 22, borderRadius: 7, border: '1.5px solid #111', display: 'grid', placeItems: 'center', color: '#fff', flex: 'none' }}>{on && <Check size={14} />}</motion.span>{i.qty}× {i.desc}</span>
              <b className="small">{money(i.qty * i.price)}</b>
            </button>
          )
        })}
      </div>
      <div className="row between" style={{ marginTop: 14 }}><span className="muted small">Total {open ? 'selecionado' : 'aprovado'}</span><b style={{ fontSize: 22 }}>{money(total)}</b></div>
      {open && (
        <div className="col" style={{ marginTop: 14, gap: 8 }}>
          <button className="btn btn-dark btn-lg" disabled={busy || !sel.length} onClick={() => decide(sel)}>Aprovar {sel.length === quote.items.length ? 'tudo' : `${sel.length} ${sel.length === 1 ? 'item' : 'itens'}`}</button>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => decide([])}>Recusar orçamento</button>
        </div>
      )}
    </motion.section>
  )
}
