import { useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { Copy, Link2, Check, X, ArrowRightLeft } from 'lucide-react'
import { useSession } from '../../session.jsx'
import { useData, useToast, spring, Empty, GlassWave } from '../../ui/ui.jsx'
import { listLinks, connectByCode, acceptLink, removeLink } from '../../data/api.js'
import { ORG_TYPES } from '../../core/schema.js'

export default function Connections() {
  const s = useSession()
  const toast = useToast()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const { data: links } = useData(() => listLinks(s.orgId), [s.orgId])

  async function connect(e) {
    e.preventDefault()
    setBusy(true)
    try { await connectByCode(s.orgId, code); setCode(''); toast('Convite enviado. Aguardando a outra empresa aceitar.') }
    catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  return (
    <div className="grid" style={{ gap: 18 }}>
      <div><h1 className="page-title">Conexões</h1><p className="page-sub">Concessionárias e proteções conectadas para encaminhar OS e dividir o atendimento.</p></div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
        <div className="card-dark" style={{ minHeight: 200 }}>
          <GlassWave style={{ inset: 0, opacity: 0.75 }} />
          <div style={{ position: 'relative' }}>
            <span className="small" style={{ opacity: 0.75 }}>Código da {s.org.name}</span>
            <div className="mono" style={{ fontSize: 44, fontWeight: 600, letterSpacing: '.12em', marginTop: 10 }}>{s.org.code || '—'}</div>
            <p className="small" style={{ opacity: 0.7, marginTop: 6 }}>Passe este código para o parceiro conectar com vocês.</p>
            <button className="btn btn-sm" style={{ background: '#fff', color: '#111', marginTop: 14 }} onClick={() => navigator.clipboard.writeText(s.org.code).then(() => toast('Código copiado'))}><Copy size={14} /> Copiar código</button>
          </div>
        </div>
        <form className="card col" onSubmit={connect} style={{ gap: 12 }}>
          <div className="card-title">Conectar com um parceiro</div>
          <p className="small muted">Digite o código que a outra empresa te passou.</p>
          <input className="input mono" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Ex.: PROT02" maxLength={8} style={{ letterSpacing: '.15em', fontSize: 18 }} aria-label="Código do parceiro" />
          <button className="btn btn-dark" disabled={busy || code.length < 4}><Link2 size={16} /> Enviar convite</button>
        </form>
      </div>

      <div className="card">
        <div className="card-title">Empresas conectadas</div>
        <div className="col" style={{ marginTop: 14 }}>
          <AnimatePresence>
            {(links || []).map((l) => (
              <motion.div key={l.id} layout className="card-flat row wrap" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 30 }} transition={spring}>
                <span className="avatar sm" style={{ background: l.other?.brand_color }}>{l.other?.name?.[0]}</span>
                <span className="grow"><b className="small">{l.other?.name}</b><span className="tiny muted" style={{ display: 'block' }}>{ORG_TYPES[l.other?.type]}</span></span>
                {l.status === 'active' ? <span className="badge green"><ArrowRightLeft size={12} /> Conectadas</span> : l.incoming ? <span className="badge amber">Quer se conectar</span> : <span className="badge">Aguardando aceite</span>}
                {l.status === 'pending' && l.incoming && <button className="btn btn-dark btn-sm" onClick={() => acceptLink(l.id).then(() => toast('Conexão aceita'))}><Check size={14} /> Aceitar</button>}
                {s.canManage && <button className="btn btn-ghost btn-sm" onClick={() => removeLink(l.id).then(() => toast('Conexão removida'))}><X size={14} /> {l.status === 'active' ? 'Desconectar' : 'Recusar'}</button>}
              </motion.div>
            ))}
          </AnimatePresence>
          {links && !links.length && <Empty icon={Link2} title="Nenhuma conexão" text="Conecte uma proteção veicular ou outra oficina para encaminhar OS entre vocês." />}
        </div>
      </div>
    </div>
  )
}
