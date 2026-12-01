import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Plus, Search, Link2, Clock, Wrench, MessageCircle } from 'lucide-react'
import { useSession } from '../../session.jsx'
import { useData, Seg, Moto, StageBadge, timeAgo, spring, Empty, useToast } from '../../ui/ui.jsx'
import { listOrders, updateStage } from '../../data/api.js'
import { maskPlate } from '../../core/schema.js'

export default function Orders({ onNew }) {
  const s = useSession()
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState(() => localStorage.getItem('noyma.osView') || 'board')
  const [q, setQ] = useState('')
  const [showDone, setShowDone] = useState(false)
  const [dragOver, setDragOver] = useState(null)
  const stageFilter = params.get('etapa')
  const { data: orders } = useData(() => listOrders(s.orgId), [s.orgId])

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (orders || []).filter((o) =>
      (!t || [o.number, o.customer?.name, o.vehicle?.model, o.vehicle?.plate].some((v) => String(v || '').toLowerCase().includes(t))) &&
      (!stageFilter || o.stage_key === stageFilter) &&
      (showDone || o.stage_key !== 'delivered' || o.org_id !== s.orgId || stageFilter === 'delivered'))
  }, [orders, q, stageFilter, showDone, s.orgId])

  const ownStages = useMemo(() => (orders || []).find((o) => o.org_id === s.orgId)?.stages || [], [orders, s.orgId])
  const lanes = ownStages.filter((st) => showDone || st.key !== 'delivered')
  const fromPartners = filtered.filter((o) => o.org_id !== s.orgId)

  const setV = (v) => { setView(v); localStorage.setItem('noyma.osView', v) }

  async function drop(stageKey, id) {
    setDragOver(null)
    const o = orders.find((x) => x.id === id)
    if (!o || o.stage_key === stageKey || o.org_id !== s.orgId) return
    await updateStage(id, { stageKey, author: { name: s.user.name, role: s.role } })
    toast(`OS ${o.number} → ${ownStages.find((x) => x.key === stageKey)?.label}`)
  }

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="row between wrap">
        <div>
          <h1 className="page-title">Ordens de serviço</h1>
          <p className="page-sub">{orders ? `${filtered.length} OS` : 'Carregando…'}{stageFilter && <> · filtrando etapa <button className="badge dark" style={{ border: 0, cursor: 'pointer' }} onClick={() => setParams({})}>{ownStages.find((x) => x.key === stageFilter)?.label} ✕</button></>}</p>
        </div>
        <button className="btn btn-dark" onClick={onNew}><Plus size={18} /> Nova OS</button>
      </div>

      <div className="row between wrap">
        <div className="row" style={{ flex: '1 1 260px', maxWidth: 420, position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: 16, color: '#999' }} />
          <input className="input" placeholder="Buscar por OS, cliente, moto ou placa" value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 42, borderRadius: 999 }} aria-label="Buscar" />
        </div>
        <div className="row wrap">
          <label className="row small" style={{ cursor: 'pointer' }}><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Mostrar entregues</label>
          <Seg value={view} onChange={setV} options={[{ value: 'board', label: 'Quadro' }, { value: 'list', label: 'Lista' }]} />
        </div>
      </div>

      {orders && !orders.length && <div className="card"><Empty icon={Wrench} title="Nenhuma OS ainda" text="Crie a primeira OS digitando ou subindo o PDF do Microwork." action={<button className="btn btn-dark" onClick={onNew}><Plus size={16} /> Nova OS</button>} /></div>}

      {orders && !!orders.length && view === 'board' && (
        <LayoutGroup>
          <div className="board">
            {lanes.map((st) => {
              const items = filtered.filter((o) => o.org_id === s.orgId && o.stage_key === st.key)
              return (
                <div key={st.key} className="lane" style={dragOver === st.key ? { background: '#e6f4cf' } : null}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(st.key) }} onDragLeave={() => setDragOver(null)}
                  onDrop={(e) => drop(st.key, e.dataTransfer.getData('text/plain'))}>
                  <div className="lane-head"><i className="dot" style={{ background: st.color }} />{st.label}<span className="lane-count">{items.length}</span></div>
                  <AnimatePresence>
                    {items.map((o) => <OrderCard key={o.id} o={o} />)}
                  </AnimatePresence>
                </div>
              )
            })}
            {!!fromPartners.length && (
              <div className="lane" style={{ background: '#e8eefc' }}>
                <div className="lane-head"><Link2 size={14} /> De parceiros<span className="lane-count">{fromPartners.length}</span></div>
                {fromPartners.map((o) => <OrderCard key={o.id} o={o} partner />)}
              </div>
            )}
          </div>
        </LayoutGroup>
      )}

      {orders && !!orders.length && view === 'list' && (
        <div className="card" style={{ padding: 8, overflowX: 'auto' }}>
          <table className="table">
            <thead><tr><th>OS</th><th>Cliente</th><th>Moto</th><th>Etapa</th><th className="hide-sm">Mecânico</th><th>Atualizada</th></tr></thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id} className="click" onClick={() => navigate(`/app/os/${o.id}`)}>
                  <td><Link to={`/app/os/${o.id}`} style={{ fontWeight: 600 }}>{o.number}</Link>{o.org_id !== s.orgId && <span className="badge blue" style={{ marginLeft: 6 }}>parceiro</span>}</td>
                  <td>{o.customer?.name}</td>
                  <td><span className="row"><Moto model={o.vehicle?.model} style={{ width: 44, height: 26 }} /> {o.vehicle?.model}</span></td>
                  <td><StageBadge stage={o.stage} /></td>
                  <td className="hide-sm">{o.mechanic || '—'}</td>
                  <td className="muted">{timeAgo(o.updated_at || o.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function OrderCard({ o, partner }) {
  const stale = Date.now() - new Date(o.updated_at || o.created_at).getTime() > 24 * 36e5 && o.stage_key !== 'delivered'
  return (
    <motion.div layout layoutId={o.id} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={spring}>
      <Link to={`/app/os/${o.id}`} className="os-card" draggable={!partner} onDragStart={(e) => e.dataTransfer.setData('text/plain', o.id)}>
        <div className="row">
          <Moto model={o.vehicle?.model} />
          <div className="grow" style={{ minWidth: 0 }}>
            <b className="small truncate" style={{ display: 'block' }}>{o.customer?.name}</b>
            <span className="tiny muted">{o.vehicle?.model} · {maskPlate(o.vehicle?.plate)}</span>
          </div>
        </div>
        <div className="row between" style={{ marginTop: 12 }}>
          <span className="tiny" style={{ fontWeight: 600 }}>OS {o.number}</span>
          <span className="row" style={{ gap: 6 }}>
            {partner && <span className="badge blue tiny">{o.stage?.label}</span>}
            {o.customer?.consent === 'opted_in' && <span className="badge green" title="Cliente autorizou o WhatsApp"><MessageCircle size={11} /></span>}
            {o.customer?.consent === 'opted_out' && <span className="badge red" title="Cliente pediu SAIR">SAIR</span>}
            <span className={'tiny ' + (stale ? '' : 'muted')} style={stale ? { color: '#e5484d', fontWeight: 500 } : null}><Clock size={11} style={{ verticalAlign: -1 }} /> {timeAgo(o.updated_at || o.created_at)}</span>
          </span>
        </div>
      </Link>
    </motion.div>
  )
}
