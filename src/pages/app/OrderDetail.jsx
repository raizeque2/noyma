import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import QRCode from 'qrcode'
import { ArrowLeft, Camera, Mic, MicOff, Send, Copy, ExternalLink, RefreshCw, Forward, Plus, Trash2, Phone, MessageCircle, Eye, X, ImagePlus } from 'lucide-react'
import { useSession } from '../../session.jsx'
import { useData, Sheet, Modal, Switch, Field, Moto, StageBadge, timeAgo, useToast, spring, ease, Empty } from '../../ui/ui.jsx'
import { getOrder, updateStage, saveQuote, regenerateLink, forwardOrder, updateOrder, listLinks, baseUrl } from '../../data/api.js'
import { uploadPhoto } from '../../data/db.js'
import { render, templateVars } from '../../core/engine.js'
import { formatPhone, maskPlate, money, quoteTotal } from '../../core/schema.js'

const MSG_STATUS = { review: ['Para revisar', 'amber'], queued: ['Na fila', ''], sent: ['Enviada', 'green'], failed: ['Falhou', 'red'], blocked: ['Bloqueada', 'red'], discarded: ['Descartada', ''], received: ['Recebida', 'blue'] }

export default function OrderDetail() {
  const { id } = useParams()
  const s = useSession()
  const [sheet, setSheet] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)
  const [fwdOpen, setFwdOpen] = useState(false)
  const [photo, setPhoto] = useState(null)
  const { data: o, loading } = useData(() => getOrder(id), [id])

  if (loading && !o) return <div className="skel" style={{ height: 480 }} />
  if (!o) return <div className="card"><Empty title="OS não encontrada" action={<Link to="/app/os" className="btn btn-light">Voltar</Link>} /></div>

  const mine = o.org_id === s.orgId
  const idx = o.stages.findIndex((x) => x.key === o.stage_key)

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="row between wrap">
        <Link to="/app/os" className="btn btn-ghost btn-sm"><ArrowLeft size={16} /> Ordens de serviço</Link>
        <div className="row wrap">
          <button className="btn btn-light btn-sm" onClick={() => setLinkOpen(true)}><Eye size={15} /> Link do cliente</button>
          {mine && s.role !== 'mechanic' && <button className="btn btn-light btn-sm" onClick={() => setFwdOpen(true)}><Forward size={15} /> Encaminhar</button>}
        </div>
      </div>

      <motion.div className="card od-head" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }}>
        <Moto model={o.vehicle?.model} className="od-moto" />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row wrap"><span className="tag">OS {o.number}</span><StageBadge stage={o.stage} />{!mine && <span className="badge blue">De {o.org?.name}</span>}{o.partner && mine && <span className="badge blue">Parceiro: {o.partner.name}</span>}</div>
          <h1 style={{ fontSize: 'clamp(24px, 3vw, 34px)', marginTop: 12 }}>{o.customer?.name}</h1>
          <p className="muted small" style={{ marginTop: 4 }}>{o.vehicle?.model} · {maskPlate(o.vehicle?.plate)}{o.vehicle?.km ? ` · ${o.vehicle.km.toLocaleString('pt-BR')} km` : ''} · {o.complaint || 'Sem descrição'}</p>
          <div className="stepper" style={{ marginTop: 18 }}>{o.stages.map((st, i) => <i key={st.key} title={st.label} className={i < idx ? 'done' : i === idx ? 'now' : ''} />)}</div>
          <div className="row between tiny muted" style={{ marginTop: 6 }}><span>{o.stages[0]?.label}</span><span>{o.stages.at(-1)?.label}</span></div>
        </div>
        {mine && <button className="btn btn-dark btn-lg od-cta" onClick={() => setSheet(true)}><Camera size={18} /> Atualizar etapa</button>}
      </motion.div>

      <div className="od-grid">
        <div className="card">
          <div className="card-title">Linha do tempo</div>
          <div className="timeline" style={{ marginTop: 18 }}>
            {o.updates.map((u, i) => {
              const st = o.stages.find((x) => x.key === u.stage_key)
              return (
                <motion.div key={u.id} className={'tl-item ' + (i === 0 ? 'current' : 'done')} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}>
                  <i className="tl-dot" />
                  <div className="row wrap" style={{ gap: 8 }}><b style={{ fontSize: 14 }}>{st?.label || u.stage_key}</b>{!u.visible && <span className="badge tiny">interno</span>}<span className="tiny muted">{u.author} · {timeAgo(u.created_at)}</span></div>
                  {u.note && <p className="small" style={{ marginTop: 4, color: '#444' }}>{u.note}</p>}
                  {!!u.photos?.length && <div className="photos">{u.photos.map((p) => <img key={p} src={p} alt="Foto da atualização" onClick={() => setPhoto(p)} />)}</div>}
                </motion.div>
              )
            })}
          </div>
        </div>

        <div className="col" style={{ gap: 16 }}>
          <CustomerCard o={o} />
          <QuoteCard o={o} editable={mine && s.role !== 'mechanic'} />
          {o.partner && <PartnerCard o={o} editable={mine && s.canManage} />}
          <div className="card">
            <div className="card-title">Mensagens desta OS</div>
            <div className="col" style={{ marginTop: 12, gap: 10 }}>
              {o.messages.map((m) => (
                <div key={m.id} className="small" style={{ padding: 12, borderRadius: 14, background: m.direction === 'in' ? '#eef4ff' : '#f6f6f3' }}>
                  <div className="row between"><span className="tiny muted">{m.direction === 'in' ? 'Cliente' : 'Noyma'} · {timeAgo(m.created_at)}</span><span className={'badge ' + (MSG_STATUS[m.status]?.[1] || '')}>{MSG_STATUS[m.status]?.[0]}</span></div>
                  <p style={{ marginTop: 6, whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>{m.body}</p>
                  {m.hold_reason && m.status !== 'sent' && <p className="tiny" style={{ marginTop: 4, color: '#b45309' }}>{m.hold_reason}</p>}
                </div>
              ))}
              {!o.messages.length && <p className="small muted">Nenhuma mensagem ainda.</p>}
            </div>
          </div>
        </div>
      </div>

      {mine && <button className="btn btn-dark btn-lg od-fab" onClick={() => setSheet(true)}><Camera size={18} /> Atualizar etapa</button>}
      <UpdateSheet open={sheet} onClose={() => setSheet(false)} o={o} />
      <LinkModal open={linkOpen} onClose={() => setLinkOpen(false)} o={o} />
      <ForwardModal open={fwdOpen} onClose={() => setFwdOpen(false)} o={o} />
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

function CustomerCard({ o }) {
  const c = o.customer
  const consent = { opted_in: ['Autorizou o WhatsApp', 'green'], opted_out: ['Pediu SAIR', 'red'], pending: ['Aguardando SIM', 'amber'] }[c?.consent] || ['—', '']
  return (
    <div className="card">
      <div className="row between"><div className="card-title">Cliente</div><span className={'badge ' + consent[1]}>{consent[0]}</span></div>
      <div className="row" style={{ marginTop: 12 }}>
        <span className="small grow"><Phone size={13} style={{ verticalAlign: -2 }} /> {formatPhone(c?.phone)}</span>
        <a className="btn btn-light btn-sm" href={`https://wa.me/${c?.phone}`} target="_blank" rel="noreferrer"><MessageCircle size={14} /> Abrir conversa</a>
      </div>
      <div className="divider" />
      <div className="grid small" style={{ gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        <span className="muted">Consultor</span><span>{o.consultant || '—'}</span>
        <span className="muted">Mecânico</span><span>{o.mechanic || '—'}</span>
        <span className="muted">Previsão</span><span>{o.promised_at ? new Date(o.promised_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</span>
        <span className="muted">Link aberto</span><span>{o.views || 0}×</span>
      </div>
      <Link to={`/app/clientes?c=${c?.id}`} className="btn btn-ghost btn-sm" style={{ marginTop: 10, paddingLeft: 0 }}>Ver no CRM →</Link>
    </div>
  )
}

// ---------- Atualizar etapa (celular do mecânico) ----------
function useDictation(onText) {
  const [on, setOn] = useState(false)
  const rec = useRef(null)
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
  useEffect(() => () => rec.current?.stop(), [])
  function toggle() {
    if (on) { rec.current?.stop(); return }
    const r = new SR()
    r.lang = 'pt-BR'; r.continuous = true; r.interimResults = false
    r.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) onText(e.results[i][0].transcript) }
    r.onend = () => setOn(false)
    r.onerror = () => setOn(false)
    rec.current = r
    r.start()
    setOn(true)
  }
  return { supported: !!SR, on, toggle }
}

function UpdateSheet({ open, onClose, o }) {
  const s = useSession()
  const toast = useToast()
  const fileRef = useRef(null)
  const idx = o.stages.findIndex((x) => x.key === o.stage_key)
  const [stageKey, setStageKey] = useState(o.stages[Math.min(idx + 1, o.stages.length - 1)]?.key)
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState([])
  const [busy, setBusy] = useState(false)
  const stage = o.stages.find((x) => x.key === stageKey)
  const [notify, setNotify] = useState(true)
  const [review, setReview] = useState(!stage?.auto)
  const dict = useDictation((t) => setNote((n) => (n ? n.trim() + ' ' : '') + t.trim()))

  useEffect(() => { if (open) { setStageKey(o.stages[Math.min(idx + 1, o.stages.length - 1)]?.key); setNote(''); setPhotos([]) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setReview(!stage?.auto); setNotify(!!stage?.visible) }, [stageKey]) // eslint-disable-line react-hooks/exhaustive-deps

  async function addPhotos(e) {
    const files = [...(e.target.files || [])].slice(0, 6)
    e.target.value = ''
    setBusy(true)
    try { const urls = await Promise.all(files.map((f) => uploadPhoto(f, o.org_id))); setPhotos((p) => [...p, ...urls]) }
    catch (err) { toast(err.message || 'Falha ao enviar foto', 'error') }
    finally { setBusy(false) }
  }

  async function save() {
    setBusy(true)
    try {
      await updateStage(o.id, { stageKey, note: note.trim(), photos, author: { name: s.user.name, role: s.role }, send: !notify ? 'none' : review ? 'review' : 'auto' })
      toast(!notify || !stage.visible ? 'Etapa atualizada' : review ? 'Etapa atualizada. Mensagem aguardando revisão.' : 'Etapa atualizada. Mensagem na fila.')
      onClose()
    } catch (err) { toast(err.message, 'error') } finally { setBusy(false) }
  }

  const preview = stage && render(stage.template, templateVars({ org: o.org, order: o, customer: o.customer, vehicle: o.vehicle, note, baseUrl: baseUrl() }))
  return (
    <Sheet open={open} onClose={onClose} title={`Atualizar OS ${o.number}`}>
      <div className="col" style={{ gap: 18 }}>
        <div className="chip-grid">
          {o.stages.map((st) => (
            <button key={st.key} className={'chip' + (st.key === stageKey ? ' on' : '')} onClick={() => setStageKey(st.key)}>
              <i className="dot" style={{ background: st.color }} />{st.label}
            </button>
          ))}
        </div>

        <div className="row" style={{ gap: 10 }}>
          <button className="btn btn-light grow" onClick={() => fileRef.current?.click()} disabled={busy}><Camera size={17} /> {photos.length ? `${photos.length} foto(s)` : 'Tirar foto'}</button>
          {dict.supported && <button className={'btn grow ' + (dict.on ? 'btn-lime' : 'btn-light')} onClick={dict.toggle}>{dict.on ? <><MicOff size={17} /> Parar</> : <><Mic size={17} /> Ditar nota</>}</button>}
          <input ref={fileRef} type="file" accept="image/*" capture="environment" multiple hidden onChange={addPhotos} />
        </div>
        {!!photos.length && (
          <div className="photos" style={{ marginTop: -6 }}>
            {photos.map((p) => (
              <span key={p} style={{ position: 'relative' }}>
                <img src={p} alt="" />
                <button onClick={() => setPhotos((x) => x.filter((y) => y !== p))} aria-label="Remover foto" style={{ position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 99, border: 0, background: '#111', color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer' }}><X size={12} /></button>
              </span>
            ))}
            <button className="icon-btn" style={{ width: 84, height: 84, borderRadius: 14 }} onClick={() => fileRef.current?.click()} aria-label="Adicionar foto"><ImagePlus size={20} /></button>
          </div>
        )}

        <Field label="Nota para o cliente" hint={dict.on ? 'Ouvindo… fale normalmente.' : 'Opcional. Escreva ou dite.'}>
          <textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: troca de óleo feita, regulando o freio" rows={3} />
        </Field>

        {stage?.visible ? (
          <div className="card-flat" style={{ background: '#fafaf7' }}>
            <div className="row between"><b className="small">Avisar o cliente no WhatsApp</b><Switch on={notify} onChange={setNotify} label="Avisar o cliente" /></div>
            <AnimatePresence initial={false}>
              {notify && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
                  <div className="bubble them" style={{ maxWidth: '100%', marginTop: 12 }}>{preview}</div>
                  <div className="row between" style={{ marginTop: 12 }}><span className="small">Revisar antes de enviar</span><Switch on={review} onChange={setReview} label="Revisar antes" /></div>
                  {o.customer?.consent !== 'opted_in' && <p className="tiny" style={{ marginTop: 8, color: '#b45309' }}>{o.customer?.consent === 'opted_out' ? 'Cliente pediu SAIR: a mensagem não será enviada.' : 'Cliente ainda não respondeu SIM: a mensagem espera a autorização.'}</p>}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : <p className="tiny muted">Etapa interna: o cliente não vê nem recebe mensagem.</p>}

        <button className="btn btn-dark btn-lg" onClick={save} disabled={busy || !stageKey}><Send size={17} /> {busy ? 'Salvando…' : 'Salvar atualização'}</button>
      </div>
    </Sheet>
  )
}

// ---------- Orçamento ----------
function QuoteCard({ o, editable }) {
  const toast = useToast()
  const q = o.quote
  const [items, setItems] = useState(q?.items?.length ? q.items : [])
  const [busy, setBusy] = useState(false)
  useEffect(() => { setItems(q?.items || []) }, [q?.updated_at, q?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const status = { draft: ['Rascunho', ''], sent: ['Aguardando cliente', 'amber'], approved: ['Aprovado', 'green'], partial: ['Aprovado em parte', 'lime'], rejected: ['Recusado', 'red'] }[q?.status]
  const setItem = (i, k) => (e) => setItems((x) => x.map((it, j) => (j === i ? { ...it, [k]: e.target.value } : it)))
  const decided = q && ['approved', 'partial', 'rejected'].includes(q.status)

  async function save(send) {
    setBusy(true)
    try { await saveQuote(o, items, { send }); toast(send ? 'Orçamento enviado ao cliente' : 'Orçamento salvo') }
    catch (e) { toast(e.message, 'error') } finally { setBusy(false) }
  }

  return (
    <div className="card">
      <div className="row between"><div className="card-title">Orçamento</div>{status && <span className={'badge ' + status[1]}>{status[0]}</span>}</div>
      {!items.length && !editable && <p className="small muted" style={{ marginTop: 10 }}>Sem orçamento.</p>}
      <div className="col" style={{ marginTop: 12, gap: 8 }}>
        {items.map((it, i) => editable && !decided ? (
          <div key={it.id || i} className="row" style={{ gap: 6 }}>
            <input className="input grow" style={{ height: 40 }} placeholder="Peça ou serviço" value={it.desc} onChange={setItem(i, 'desc')} aria-label="Descrição" />
            <input className="input" style={{ height: 40, width: 56, padding: '0 8px' }} inputMode="numeric" value={it.qty} onChange={setItem(i, 'qty')} aria-label="Quantidade" />
            <input className="input" style={{ height: 40, width: 96, padding: '0 10px' }} inputMode="decimal" value={it.price} onChange={setItem(i, 'price')} aria-label="Preço" />
            <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={() => setItems((x) => x.filter((_, j) => j !== i))} aria-label="Remover"><Trash2 size={14} /></button>
          </div>
        ) : (
          <div key={it.id || i} className="row between small" style={{ opacity: it.approved === false ? 0.45 : 1 }}>
            <span>{it.approved === true ? '✅ ' : it.approved === false ? '✕ ' : ''}{it.qty}× {it.desc}</span><b>{money(it.qty * it.price)}</b>
          </div>
        ))}
      </div>
      {editable && !decided && <button className="btn btn-ghost btn-sm" style={{ marginTop: 8, paddingLeft: 0 }} onClick={() => setItems((x) => [...x, { desc: '', qty: 1, price: '' }])}><Plus size={14} /> Adicionar item</button>}
      {!!items.length && (<>
        <div className="divider" />
        <div className="row between"><span className="small muted">{decided ? 'Total aprovado' : 'Total'}</span><b style={{ fontSize: 20 }}>{money(quoteTotal(items, decided))}</b></div>
      </>)}
      {editable && !!items.length && (
        <div className="row" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
          {decided ? <button className="btn btn-light btn-sm" onClick={() => saveQuote(o, items.map((i) => ({ ...i, approved: null })))}>Novo orçamento</button> : (<>
            <button className="btn btn-light btn-sm" disabled={busy} onClick={() => save(false)}>Salvar</button>
            <button className="btn btn-dark btn-sm" disabled={busy} onClick={() => save(true)}><Send size={14} /> Enviar ao cliente</button>
          </>)}
        </div>
      )}
    </div>
  )
}

function PartnerCard({ o, editable }) {
  return (
    <div className="card">
      <div className="card-title">Parceiro</div>
      <p className="small muted" style={{ marginTop: 6 }}>{o.partner.name} acompanha esta OS e recebe as atualizações.</p>
      <div className="field" style={{ marginTop: 12 }}>
        <span>Quem fala com o cliente</span>
        <select className="input select" disabled={!editable} value={o.contact_by} onChange={(e) => updateOrder(o.id, { contact_by: e.target.value })}>
          <option value="self">{o.org?.name} (nós)</option>
          <option value="partner">{o.partner.name}</option>
        </select>
      </div>
    </div>
  )
}

function LinkModal({ open, onClose, o }) {
  const toast = useToast()
  const [qr, setQr] = useState('')
  const url = `${baseUrl()}/r/${o.tracking_token}`
  useEffect(() => { if (open) QRCode.toDataURL(url, { width: 360, margin: 1 }).then(setQr) }, [open, url])
  return (
    <Modal open={open} onClose={onClose} title="Link do cliente">
      <div className="col" style={{ gap: 16, alignItems: 'center', textAlign: 'center' }}>
        {qr && <motion.img src={qr} alt="QR code do link" width="200" height="200" style={{ borderRadius: 18 }} initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring} />}
        <code className="small" style={{ background: '#f4f4f0', padding: '10px 14px', borderRadius: 12, wordBreak: 'break-all' }}>{url}</code>
        <p className="tiny muted">Mostra só o primeiro nome e a placa mascarada. {o.token_expires_at ? `Expira em ${new Date(o.token_expires_at).toLocaleDateString('pt-BR')}.` : 'Expira 7 dias após a entrega.'} Aberto {o.views || 0}×.</p>
        <div className="row wrap" style={{ justifyContent: 'center' }}>
          <button className="btn btn-dark btn-sm" onClick={() => navigator.clipboard.writeText(url).then(() => toast('Link copiado'))}><Copy size={14} /> Copiar</button>
          <a className="btn btn-light btn-sm" href={url} target="_blank" rel="noreferrer"><ExternalLink size={14} /> Abrir</a>
          <button className="btn btn-danger btn-sm" onClick={async () => { await regenerateLink(o.id); toast('Link antigo revogado. Novo link gerado.') }}><RefreshCw size={14} /> Revogar e gerar novo</button>
        </div>
      </div>
    </Modal>
  )
}

function ForwardModal({ open, onClose, o }) {
  const s = useSession()
  const toast = useToast()
  const { data: links } = useData(() => listLinks(s.orgId), [s.orgId, open])
  const active = (links || []).filter((l) => l.status === 'active')
  return (
    <Modal open={open} onClose={onClose} title="Encaminhar OS">
      <p className="small muted" style={{ marginBottom: 16 }}>A moto passa para a empresa parceira. Vocês continuam vendo a OS e o histórico.</p>
      <div className="col">
        {active.map((l) => (
          <button key={l.id} className="card-flat row" style={{ cursor: 'pointer', textAlign: 'left' }} onClick={async () => { await forwardOrder(o.id, l.other.id); toast(`OS encaminhada para ${l.other.name}`); onClose() }}>
            <span className="avatar sm" style={{ background: l.other.brand_color }}>{l.other.name[0]}</span>
            <span className="grow"><b className="small">{l.other.name}</b><span className="tiny muted" style={{ display: 'block' }}>{l.other.type === 'protection' ? 'Proteção veicular' : 'Concessionária / oficina'}</span></span>
            <Forward size={16} />
          </button>
        ))}
        {links && !active.length && <Empty title="Nenhuma conexão ativa" text="Conecte uma empresa parceira em Conexões." action={<Link to="/app/conexoes" className="btn btn-light btn-sm" onClick={onClose}>Abrir conexões</Link>} />}
      </div>
    </Modal>
  )
}
