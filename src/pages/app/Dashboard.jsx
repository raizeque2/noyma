import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { Plus, Wrench, AlertTriangle, MessageCircle, FileClock, Smartphone, ArrowUpRight } from 'lucide-react'
import { useSession } from '../../session.jsx'
import { useData, Counter, Sparkline, GlassWave, Avatar, timeAgo, ease, spring, Trend } from '../../ui/ui.jsx'
import { listOrders, listMessages, listNps, listActivity } from '../../data/api.js'
import { sameLocalDay } from '../../core/engine.js'
import { PLANS, FINAL_STAGE } from '../../core/schema.js'

const days = (n) => Array.from({ length: n }, (_, i) => new Date(Date.now() - (n - 1 - i) * 864e5))
const perDay = (rows, field) => days(7).map((d) => rows.filter((r) => r[field] && sameLocalDay(r[field], d)).length)
const pct = (a, b) => (b >= 3 ? ((a - b) / b) * 100 : null) // base pequena gera % sem sentido

function greet() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

export default function Dashboard({ onNew }) {
  const s = useSession()
  const { data } = useData(async () => {
    const [orders, msgs, nps, activity] = await Promise.all([listOrders(s.orgId), listMessages(s.orgId), listNps(s.orgId), listActivity(s.orgId)])
    return { orders, msgs, nps, activity }
  }, [s.orgId])
  if (!data) return <div className="skel" style={{ height: 420 }} />

  const { orders, msgs, nps, activity } = data
  const own = orders.filter((o) => o.org_id === s.orgId)
  const open = own.filter((o) => o.stage_key !== FINAL_STAGE)
  const ready = own.filter((o) => o.stage_key === 'ready')
  const out = msgs.filter((m) => m.direction === 'out')
  const sentToday = out.filter((m) => m.status === 'sent' && m.sent_at && sameLocalDay(m.sent_at, new Date()) && !['optout_ack', 'system'].includes(m.kind)).length
  const limit = PLANS[s.org.plan]?.dailyMessages || 10
  const npsAvg = nps.length ? nps.reduce((a, n) => a + n.score, 0) / nps.length : 0
  const created = perDay(own, 'created_at')
  const sent = perDay(out.filter((m) => m.status === 'sent'), 'sent_at')
  const stalled = open.filter((o) => Date.now() - new Date(o.updated_at || o.created_at).getTime() > 24 * 36e5)
  const review = msgs.filter((m) => m.status === 'review')
  const inbox = msgs.filter((m) => m.direction === 'in' && !m.read)
  const stages = own[0]?.stages || []
  const byStage = stages.filter((st) => st.key !== FINAL_STAGE).map((st) => ({ ...st, n: open.filter((o) => o.stage_key === st.key).length }))
  const maxN = Math.max(1, ...byStage.map((b) => b.n))

  const kpis = [
    { label: 'OS em andamento', value: open.length, sub: `${created.reduce((a, b) => a + b, 0)} abertas em 7 dias`, spark: created, trend: pct(created.slice(4).reduce((a, b) => a + b, 0), created.slice(0, 3).reduce((a, b) => a + b, 0)) },
    { label: 'Prontas para retirada', value: ready.length, sub: 'aguardando o cliente', spark: perDay(ready, 'updated_at') },
    { label: 'Mensagens hoje', value: sentToday, sub: `de ${limit} do plano ${PLANS[s.org.plan]?.label}`, spark: sent, meter: sentToday / limit },
    { label: 'NPS médio', value: npsAvg, sub: `${nps.length} avaliações`, spark: nps.slice(-7).map((n) => n.score), fmt: (v) => v.toFixed(1).replace('.', ',') }
  ]

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="row between wrap">
        <div>
          <h1 className="page-title">{greet()}, {s.user.name.split(' ')[0]}</h1>
          <p className="page-sub">Veja como está a oficina agora.</p>
        </div>
        <button className="btn btn-dark" onClick={onNew}><Plus size={18} /> Nova OS</button>
      </div>

      <div className="dash-top">
        {kpis.map((k, i) => (
          <motion.div key={k.label} className="card" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.6, ease }}>
            <div className="row between"><span className="small muted">{k.label}</span><Trend value={k.trend} /></div>
            <div className="kpi-value mono"><Counter value={k.value} format={k.fmt} /></div>
            <div className="tiny muted">{k.sub}</div>
            {k.meter != null
              ? <div className={'meter' + (k.meter >= 1 ? ' full' : k.meter > 0.75 ? ' warn' : '')} style={{ marginTop: 18 }}><i style={{ width: `${Math.min(100, k.meter * 100)}%` }} /></div>
              : <div style={{ marginTop: 8 }}><Sparkline data={k.spark} /></div>}
          </motion.div>
        ))}
        <motion.div className="card-dark dash-hero" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2, ...spring }}>
          <GlassWave style={{ inset: 0, opacity: 0.85 }} />
          <div style={{ position: 'relative' }}>
            <div className="row between"><span className="small" style={{ opacity: 0.8 }}>{s.org.name}</span><img src="/icon-light.svg" width="34" height="26" alt="" /></div>
            <div style={{ fontSize: 40, fontWeight: 600, letterSpacing: '-.04em', marginTop: 14 }}><Counter value={own.length} /></div>
            <div className="small" style={{ opacity: 0.7 }}>OS no total</div>
            <div className="row" style={{ marginTop: 18 }}>
              <button className="btn btn-sm" style={{ background: '#fff', color: '#111' }} onClick={onNew}><Plus size={14} /> Nova OS</button>
              <Link to="/app/os" className="btn btn-sm" style={{ background: 'rgba(255,255,255,.14)', color: '#fff' }}><Wrench size={14} /> Quadro</Link>
            </div>
          </div>
        </motion.div>
      </div>

      <div className="dash-mid">
        <div className="card">
          <div className="row between wrap">
            <div><div className="card-title">Fluxo da oficina</div><div className="card-sub">OS em andamento por etapa</div></div>
            <div className="row wrap tiny muted" style={{ gap: 12 }}>{byStage.slice(0, 4).map((b) => <span key={b.key} className="row" style={{ gap: 6 }}><i className="dot" style={{ background: b.color }} />{b.label}</span>)}</div>
          </div>
          <div className="bars">
            {byStage.map((b, i) => (
              <Link to={`/app/os?etapa=${b.key}`} key={b.key} className="bar-col" title={`${b.label}: ${b.n}`}>
                <span className="bar-n mono">{b.n}</span>
                <div className="bar-track">
                  <motion.div className="bar-fill" style={{ background: b.n ? b.color : '#e5e5df' }} initial={{ height: 0 }} animate={{ height: `${Math.max(6, (b.n / maxN) * 100)}%` }} transition={{ delay: 0.15 + i * 0.06, duration: 0.9, ease }} />
                </div>
                <span className="bar-label">{b.label}</span>
              </Link>
            ))}
          </div>
        </div>
        <div className="card">
          <div className="card-title">Atividades</div>
          <div className="card-sub">Últimas atualizações</div>
          <div className="col" style={{ marginTop: 14, gap: 14 }}>
            {activity.slice(0, 6).map((a, i) => (
              <motion.div key={a.id} className="row" style={{ alignItems: 'flex-start' }} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.05 }}>
                <Avatar name={a.author} size="sm" />
                <div className="grow">
                  <div className="small"><b>{a.author}</b> {a.note === 'OS aberta' ? 'abriu a' : 'atualizou a'} <Link to={`/app/os/${a.order_id}`} style={{ fontWeight: 600 }}>OS {a.order?.number}</Link></div>
                  <div className="tiny muted truncate">{a.customer?.name} · {timeAgo(a.created_at)}</div>
                </div>
              </motion.div>
            ))}
            {!activity.length && <p className="small muted">Nenhuma atividade ainda.</p>}
          </div>
        </div>
      </div>

      <div className="dash-bottom">
        <Attention icon={FileClock} title="Mensagens para revisar" n={review.length} to="/app/mensagens" text="Aguardando sua aprovação antes de sair." />
        <Attention icon={MessageCircle} title="Clientes responderam" n={inbox.length} to="/app/mensagens?aba=recebidas" text="Respostas que precisam de alguém da equipe." />
        <Attention icon={AlertTriangle} title="OS paradas há +24h" n={stalled.length} to="/app/os" text="Sem atualização: o cliente pode estar esperando." warn />
        <div className="card">
          <div className="row"><span className="avatar sm" style={{ background: '#111', color: '#fff' }}><Smartphone size={14} /></span><b className="small">WhatsApp</b>
            <span className={'badge ' + (s.org.wa_provider === 'simulator' ? 'amber' : 'green')} style={{ marginLeft: 'auto' }}>{s.org.wa_provider === 'simulator' ? 'Simulador' : s.org.wa_provider === 'meta_cloud' ? 'API oficial' : 'Conectado'}</span></div>
          <p className="tiny muted" style={{ marginTop: 10, lineHeight: 1.5 }}>Use um chip dedicado só para a oficina. Sem a API oficial da Meta, o número pode ser banido.</p>
          {s.canManage && <Link to="/app/config?aba=whatsapp" className="btn btn-light btn-sm" style={{ marginTop: 12 }}>Configurar <ArrowUpRight size={14} /></Link>}
        </div>
      </div>
    </div>
  )
}

function Attention({ icon: Icon, title, n, to, text, warn }) {
  return (
    <Link to={to} className="card attn">
      <div className="row between">
        <span className="avatar sm" style={{ background: warn && n ? '#fde8e8' : '#f1f1ed', color: warn && n ? '#e5484d' : '#111' }}><Icon size={14} /></span>
        <span className="kpi-value mono" style={{ margin: 0, fontSize: 28 }}><Counter value={n} /></span>
      </div>
      <b className="small" style={{ display: 'block', marginTop: 12 }}>{title}</b>
      <p className="tiny muted" style={{ marginTop: 4 }}>{text}</p>
    </Link>
  )
}
