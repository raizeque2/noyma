import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { NavLink, Route, Routes, useLocation, useNavigate, Navigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { LayoutGrid, Wrench, Users, MessageCircle, Link2, Settings, Plus, Bell, LogOut, ChevronDown, Check, FlaskConical, Sparkles } from 'lucide-react'
import { useSession } from '../../session.jsx'
import { Avatar, spring, useData, ease } from '../../ui/ui.jsx'
import { listMessages, runSimulator } from '../../data/api.js'
import { isDemo } from '../../data/db.js'
import { ROLES, trialDaysLeft } from '../../core/schema.js'
import NewOrder from './NewOrder.jsx'

const Dashboard = lazy(() => import('./Dashboard.jsx'))
const Orders = lazy(() => import('./Orders.jsx'))
const OrderDetail = lazy(() => import('./OrderDetail.jsx'))
const Customers = lazy(() => import('./Customers.jsx'))
const Messages = lazy(() => import('./Messages.jsx'))
const Connections = lazy(() => import('./Connections.jsx'))
const SettingsPage = lazy(() => import('./Settings.jsx'))

const NAV = [
  { to: '/app', icon: LayoutGrid, label: 'Painel', end: true, roles: ['owner', 'admin', 'consultant'] },
  { to: '/app/os', icon: Wrench, label: 'Ordens de serviço' },
  { to: '/app/clientes', icon: Users, label: 'Clientes (CRM)', roles: ['owner', 'admin', 'consultant'] },
  { to: '/app/mensagens', icon: MessageCircle, label: 'Mensagens', roles: ['owner', 'admin', 'consultant'] },
  { to: '/app/conexoes', icon: Link2, label: 'Conexões', roles: ['owner', 'admin'], extra: true },
  { to: '/app/config', icon: Settings, label: 'Configurações', roles: ['owner', 'admin'] }
]

export default function Shell() {
  const s = useSession()
  const loc = useLocation()
  const [newOpen, setNewOpen] = useState(false)
  const nav = NAV.filter((n) => !n.roles || n.roles.includes(s.role))
  const isMechanic = s.role === 'mechanic'

  // Simulador de WhatsApp: envia a fila das empresas que usam o provedor "simulator".
  const simOrgs = s.mems.filter((m) => m.org.wa_provider === 'simulator').map((m) => m.org_id).join(',')
  useEffect(() => {
    if (!simOrgs) return
    const ids = simOrgs.split(',')
    const tick = () => runSimulator(ids).catch(console.error)
    tick()
    const t = setInterval(tick, 4000)
    return () => clearInterval(t)
  }, [simOrgs])

  return (
    <div className="shell">
      <div className="rail-wrap">
        <nav className="rail" aria-label="Navegação principal">
          <NavLink to={isMechanic ? '/app/os' : '/app'} className="rail-logo" aria-label="Noyma"><img src="/icon.svg" width="30" height="23" alt="" /></NavLink>
          <button className="rail-plus" onClick={() => setNewOpen(true)} aria-label="Nova OS" title="Nova OS"><Plus size={20} /></button>
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '') + (n.extra ? ' rail-extra' : '')} aria-label={n.label}>
              {({ isActive }) => (<>
                {isActive && <motion.span layoutId="rail-active" className="rail-active" transition={spring} />}
                <n.icon size={19} />
                <span className="rail-tip">{n.label}</span>
              </>)}
            </NavLink>
          ))}
          <div className="spacer" />
        </nav>
      </div>

      <main className="main">
        <TopBar />
        {isDemo && <DemoRibbon />}
        {s.canManage && <TrialBanner org={s.org} />}
        <AnimatePresence mode="wait">
          <motion.div key={loc.pathname.split('/').slice(0, 3).join('/')} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease }}>
            <Suspense fallback={<PageSkeleton />}>
              <Routes location={loc}>
                <Route index element={isMechanic ? <Navigate to="/app/os" replace /> : <Dashboard onNew={() => setNewOpen(true)} />} />
                <Route path="os" element={<Orders onNew={() => setNewOpen(true)} />} />
                <Route path="os/:id" element={<OrderDetail />} />
                <Route path="clientes" element={<Customers />} />
                <Route path="mensagens" element={<Messages />} />
                <Route path="conexoes" element={<Connections />} />
                <Route path="config" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/app" replace />} />
              </Routes>
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>
      <NewOrder open={newOpen} onClose={() => setNewOpen(false)} />
    </div>
  )
}

function PageSkeleton() {
  return (
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
      {[0, 1, 2, 3].map((i) => <div key={i} className="skel" style={{ height: 150 }} />)}
    </div>
  )
}

function DemoRibbon() {
  return (
    <div className="notice info" style={{ marginBottom: 18, alignItems: 'center' }}>
      <FlaskConical size={18} style={{ flex: 'none' }} />
      <span><b>Modo demonstração.</b> Dados fictícios salvos só neste navegador. O WhatsApp é simulado: responda como cliente em <NavLink to="/app/mensagens" style={{ textDecoration: 'underline' }}>Mensagens</NavLink>.</span>
    </div>
  )
}

function TrialBanner({ org }) {
  const days = trialDaysLeft(org)
  if (days == null) return null
  return (
    <div className={'notice' + (days > 0 ? ' info' : '')} style={{ marginBottom: 18, alignItems: 'center' }}>
      <Sparkles size={18} style={{ flex: 'none' }} />
      <span className="grow">{days > 0 ? <>Teste grátis do <b>Pro</b>: {days === 1 ? 'último dia' : `faltam ${days} dias`}.</> : <>Seu teste acabou. A empresa está no <b>Grátis</b> (10 mensagens por dia).</>}</span>
      <NavLink to="/app/config?aba=plano" className="btn btn-dark btn-sm">Assinar</NavLink>
    </div>
  )
}

function TopBar() {
  const s = useSession()
  const navigate = useNavigate()
  const [menu, setMenu] = useState(null)
  const ref = useRef(null)
  const { data: msgs } = useData(() => (s.orgId ? listMessages(s.orgId) : []), [s.orgId])
  const pending = (msgs || []).filter((m) => m.status === 'review').length
  const inbox = (msgs || []).filter((m) => m.direction === 'in' && !m.read).length

  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setMenu(null)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  return (
    <div className="topbar" ref={ref}>
      <div style={{ position: 'relative' }}>
        <button className="org-switch" onClick={() => setMenu(menu === 'org' ? null : 'org')} aria-haspopup="menu">
          <span className="avatar sm" style={{ background: s.org?.brand_color || undefined }}>{s.org?.name?.[0]}</span>
          <span style={{ fontWeight: 600, fontSize: 14 }} className="truncate">{s.org?.name}</span>
          <span className="badge hide-sm">{ROLES[s.role]}</span>
          <ChevronDown size={16} />
        </button>
        <AnimatePresence>
          {menu === 'org' && (
            <motion.div className="menu" style={{ top: 52, left: 0 }} initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} transition={spring} role="menu">
              <div className="tiny muted" style={{ padding: '6px 12px' }}>Suas empresas</div>
              {s.mems.map((m) => (
                <button key={m.org_id} onClick={() => { s.setOrgId(m.org_id); setMenu(null); navigate('/app') }}>
                  <span className="avatar xs" style={{ background: m.org.brand_color }}>{m.org.name[0]}</span>
                  <span className="grow truncate">{m.org.name}</span>
                  {m.org_id === s.orgId && <Check size={16} />}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="row">
        {s.role !== 'mechanic' && (
          <NavLink to="/app/mensagens" className="icon-btn" aria-label={`${pending + inbox} pendências`}>
            <Bell size={18} />
            {pending + inbox > 0 && <span className="dot-badge">{pending + inbox}</span>}
          </NavLink>
        )}
        <div style={{ position: 'relative' }}>
          <button onClick={() => setMenu(menu === 'me' ? null : 'me')} style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer' }} aria-label="Conta">
            <Avatar name={s.user?.name} />
          </button>
          <AnimatePresence>
            {menu === 'me' && (
              <motion.div className="menu" style={{ top: 50, right: 0 }} initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} transition={spring} role="menu">
                <div style={{ padding: '8px 12px' }}>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{s.user?.name}</div>
                  <div className="tiny muted">{s.user?.email}</div>
                </div>
                <div className="divider" style={{ margin: '4px 0' }} />
                <button onClick={async () => { await s.logout(); navigate('/') }}><LogOut size={16} /> Sair</button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
