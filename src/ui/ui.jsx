import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, animate, useInView } from 'motion/react'
import { CheckCircle2, AlertCircle, X } from 'lucide-react'

export const spring = { type: 'spring', stiffness: 380, damping: 32 }
export const ease = [0.22, 1, 0.36, 1]

// ---------- Dados reativos ----------
/** Executa `fn` e refaz quando o banco muda (evento db:change). */
export function useData(fn, deps = []) {
  const [state, setState] = useState({ data: undefined, error: null, loading: true })
  const fnRef = useRef(fn)
  fnRef.current = fn
  const run = useCallback(() => {
    let alive = true
    Promise.resolve()
      .then(() => fnRef.current())
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => alive && setState((s) => ({ ...s, error, loading: false })))
    return () => { alive = false }
  }, [])
  useEffect(() => {
    let cancel = run()
    let t
    const onChange = () => { clearTimeout(t); t = setTimeout(() => { cancel(); cancel = run() }, 60) }
    window.addEventListener('db:change', onChange)
    return () => { cancel(); clearTimeout(t); window.removeEventListener('db:change', onChange) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}

// ---------- Toast ----------
const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const push = useCallback((text, type = 'ok') => {
    const id = Math.random()
    setItems((x) => [...x, { id, text, type }])
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3600)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div key={t.id} className="toast" initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.96 }} transition={spring}>
              {t.type === 'error' ? <AlertCircle size={18} color="#f87171" /> : <CheckCircle2 size={18} color="#a3e635" />}
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}

// ---------- Sobreposições ----------
function useEsc(onClose) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev }
  }, [onClose])
}

export function Modal({ open, onClose, title, children, wide }) {
  return (
    <AnimatePresence>
      {open && <ModalInner {...{ onClose, title, children, wide }} />}
    </AnimatePresence>
  )
}
function ModalInner({ onClose, title, children, wide }) {
  useEsc(onClose)
  return (
    <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div role="dialog" aria-modal="true" aria-label={title} className={'modal' + (wide ? ' wide' : '')}
        initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98 }} transition={spring}>
        {title && (
          <div className="row between" style={{ marginBottom: 18 }}>
            <h3 style={{ fontSize: 22 }}>{title}</h3>
            <button className="icon-btn" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
          </div>
        )}
        {children}
      </motion.div>
    </motion.div>
  )
}

export function Sheet({ open, onClose, children, title }) {
  return <AnimatePresence>{open && <SheetInner {...{ onClose, children, title }} />}</AnimatePresence>
}
function SheetInner({ onClose, children, title }) {
  useEsc(onClose)
  return (
    <motion.div className="overlay sheet-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div role="dialog" aria-modal="true" aria-label={title} className="sheet" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}
        drag="y" dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }} onDragEnd={(_, i) => i.offset.y > 120 && onClose()}>
        <div className="sheet-grip" />
        {title && <h3 style={{ fontSize: 21, marginBottom: 16 }}>{title}</h3>}
        {children}
      </motion.div>
    </motion.div>
  )
}

export function Drawer({ open, onClose, children }) {
  return <AnimatePresence>{open && <DrawerInner {...{ onClose, children }} />}</AnimatePresence>
}
function DrawerInner({ onClose, children }) {
  useEsc(onClose)
  return (
    <motion.div className="overlay drawer-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div role="dialog" aria-modal="true" className="drawer" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 300, damping: 34 }}>
        {children}
      </motion.div>
    </motion.div>
  )
}

// ---------- Controles ----------
export function Field({ label, error, children, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {error ? <em className="err">{error}</em> : hint ? <em className="tiny muted" style={{ fontStyle: 'normal' }}>{hint}</em> : null}
    </label>
  )
}

export function Switch({ on, onChange, label }) {
  return <button type="button" role="switch" aria-checked={!!on} aria-label={label} className={'switch' + (on ? ' on' : '')} onClick={() => onChange(!on)} />
}

export function Seg({ value, onChange, options }) {
  const id = useId()
  return (
    <div className="seg" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {value === o.value && <motion.span layoutId={id} className="seg-bg" transition={spring} />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

// ---------- Visuais ----------
export function Counter({ value, format = (v) => Math.round(v).toLocaleString('pt-BR') }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true })
  const prev = useRef(0)
  useEffect(() => {
    if (!inView || !ref.current) return
    const c = animate(prev.current, Number(value) || 0, { duration: 1.1, ease, onUpdate: (v) => { if (ref.current) ref.current.textContent = format(v) } })
    prev.current = Number(value) || 0
    return () => c.stop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, inView])
  return <span ref={ref}>{format(0)}</span>
}

export function Sparkline({ data = [], color = '#111', height = 36 }) {
  const w = 160
  const max = Math.max(1, ...data), min = Math.min(0, ...data)
  const pts = data.map((v, i) => [(i / Math.max(1, data.length - 1)) * w, height - 4 - ((v - min) / (max - min || 1)) * (height - 8)])
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" height={height} preserveAspectRatio="none" aria-hidden>
      <motion.path d={d} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.4, ease }} />
    </svg>
  )
}

export function Trend({ value }) {
  if (value == null || !isFinite(value)) return null
  const up = value >= 0
  return <span className={'badge ' + (up ? 'green' : 'red')}>{up ? '↗' : '↘'} {Math.abs(Math.round(value))}%</span>
}

export function Avatar({ name = '', size = '' }) {
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?'
  return <span className={'avatar ' + size} aria-hidden>{ini}</span>
}

const MOTOS = ['adv-160', 'biz-125', 'cb-300f-twister', 'cb-500f', 'cg-160-fan', 'cg-160-start', 'cg-160-titan', 'elite-125', 'nx-500', 'nxr-160-bros', 'pcx-160', 'pop-110i', 'xr-300l-tornado', 'xre-300-sahara']
export function motoImage(model = '') {
  const m = model.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const hit = MOTOS.find((k) => m.includes(k)) || MOTOS.find((k) => m.includes(k.split('-').slice(0, 2).join('-'))) || (m.includes('biz') ? 'biz-125-es' : null)
  return hit ? `/motos/${hit === 'biz-125' ? 'biz-125-es' : hit}.svg` : '/motos/cg-160-titan.svg'
}
export function Moto({ model, className = 'moto-thumb', ...rest }) {
  return <img src={motoImage(model)} alt="" className={className} loading="lazy" {...rest} />
}

export function Reveal({ children, delay = 0, y = 24, as = 'div', ...rest }) {
  const M = motion[as]
  return (
    <M initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.8, ease, delay }} {...rest}>
      {children}
    </M>
  )
}

/** Onda de vidro verde-limão animada, inspirada na referência. */
export function GlassWave({ style, className = '' }) {
  return (
    <div className={'glass-wave ' + className} style={style} aria-hidden>
      <div className="blob" style={{ width: '55%', height: '70%', right: '-8%', top: '5%', background: 'radial-gradient(circle at 40% 40%, #d9f99d, #84cc16 60%, transparent 70%)' }} />
      <div className="blob" style={{ width: '45%', height: '60%', left: '-10%', bottom: '-10%', background: 'radial-gradient(circle at 50% 50%, #bef264, #65a30d 55%, transparent 70%)', opacity: 0.7 }} />
      <svg viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="gw1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f7fee7" stopOpacity=".95" />
            <stop offset=".35" stopColor="#bef264" stopOpacity=".9" />
            <stop offset=".7" stopColor="#4d7c0f" stopOpacity=".85" />
            <stop offset="1" stopColor="#1a2e05" stopOpacity=".9" />
          </linearGradient>
          <linearGradient id="gw2" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity=".9" />
            <stop offset=".5" stopColor="#a3e635" stopOpacity=".7" />
            <stop offset="1" stopColor="#365314" stopOpacity=".8" />
          </linearGradient>
          <filter id="gwSoft"><feGaussianBlur stdDeviation="2" /></filter>
        </defs>
        <g className="ribbon">
          <path d="M-100 520 C 200 380, 380 620, 640 430 S 1050 160, 1320 260 L 1320 640 L -100 640 Z" fill="url(#gw1)" opacity=".85" />
        </g>
        <g className="ribbon r2">
          <path d="M-80 600 C 260 470, 420 560, 700 380 S 1080 120, 1300 90" stroke="url(#gw2)" strokeWidth="70" fill="none" strokeLinecap="round" opacity=".75" />
        </g>
        <g className="ribbon r3" filter="url(#gwSoft)">
          <path d="M-60 560 C 280 430, 460 520, 720 350 S 1100 100, 1300 60" stroke="#ffffff" strokeWidth="6" fill="none" opacity=".8" />
          <path d="M-60 610 C 300 500, 480 600, 760 420 S 1120 200, 1300 160" stroke="#ecfccb" strokeWidth="3" fill="none" opacity=".7" />
        </g>
      </svg>
    </div>
  )
}

export function StageBadge({ stage }) {
  if (!stage) return null
  return <span className="badge"><i className="dot" style={{ background: stage.color }} />{stage.label}</span>
}

export function Empty({ icon: Icon, title, text, action }) {
  return (
    <div style={{ textAlign: 'center', padding: '48px 16px' }}>
      {Icon && <div style={{ width: 56, height: 56, borderRadius: 99, background: '#efefea', display: 'grid', placeItems: 'center', margin: '0 auto 14px' }}><Icon size={22} /></div>}
      <div style={{ fontWeight: 600 }}>{title}</div>
      {text && <p className="muted small" style={{ marginTop: 6, maxWidth: 360, marginInline: 'auto' }}>{text}</p>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  )
}

export function timeAgo(iso) {
  if (!iso) return ''
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'agora'
  if (s < 3600) return `há ${Math.floor(s / 60)} min`
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`
  if (s < 86400 * 7) return `há ${Math.floor(s / 86400)} d`
  return new Date(iso).toLocaleDateString('pt-BR')
}
