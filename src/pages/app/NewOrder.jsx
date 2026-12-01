import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileUp, Loader2, Printer } from 'lucide-react'
import { Modal, Field, useToast, useData } from '../../ui/ui.jsx'
import { useSession } from '../../session.jsx'
import { createOrder, listMembers, baseUrl } from '../../data/api.js'
import { readMicroworkPdf, stampQr } from '../../data/pdfOs.js'

export const HONDA_MODELS = ['CG 160 Titan', 'CG 160 Fan', 'CG 160 Start', 'Biz 125', 'Pop 110i', 'Elite 125', 'PCX 160', 'ADV 160', 'NXR 160 Bros', 'XRE 300 Sahara', 'XR 300L Tornado', 'CB 300F Twister', 'CB 500F', 'NX 500']
const EMPTY = { number: '', customer_name: '', customer_phone: '', vehicle_model: '', vehicle_plate: '', km: '', complaint: '', promised_at: '', mechanic: '', consent_at_desk: true }

export default function NewOrder({ open, onClose }) {
  const s = useSession()
  const toast = useToast()
  const navigate = useNavigate()
  const fileRef = useRef(null)
  const [f, setF] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [pdf, setPdf] = useState(null)
  const { data: members } = useData(() => (s.orgId ? listMembers(s.orgId) : []), [s.orgId])
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  const close = () => { setF(EMPTY); setErrors({}); setPdf(null); onClose() }

  async function onPdf(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const { fields, bytes } = await readMicroworkPdf(file)
      setPdf(bytes)
      setF((x) => ({ ...x, ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v)), source: 'microwork_pdf' }))
      const missing = ['customer_phone', 'customer_name', 'vehicle_model'].filter((k) => !fields[k])
      toast(missing.length ? 'PDF lido. Confira os campos em branco.' : 'PDF lido. Confira os dados antes de salvar.')
    } catch (err) {
      toast(err.message || 'Não consegui ler o PDF', 'error')
    } finally { setBusy(false) }
  }

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    try {
      const order = await createOrder(s.org, f, { name: s.user.name, role: s.role })
      toast(`OS ${order.number} criada`)
      if (pdf) await stampQr(pdf, `${baseUrl()}/r/${order.tracking_token}`, `OS #${order.number}`).catch(() => {})
      close()
      navigate(`/app/os/${order.id}`)
    } catch (err) {
      setErrors(err.fields || {})
      toast(err.message, 'error')
    } finally { setBusy(false) }
  }

  const mechanics = (members || []).filter((m) => m.role === 'mechanic')
  return (
    <Modal open={open} onClose={close} title="Nova ordem de serviço" wide>
      <form onSubmit={submit} className="grid" style={{ gap: 18 }}>
        <button type="button" className="card-flat row" onClick={() => fileRef.current?.click()} style={{ cursor: 'pointer', borderStyle: 'dashed', textAlign: 'left', background: '#fafaf7' }}>
          <span className="avatar" style={{ background: '#111', color: '#fff' }}>{busy ? <Loader2 size={18} className="spin" /> : <FileUp size={18} />}</span>
          <span className="grow">
            <b style={{ fontSize: 14 }}>Ler PDF da OS do Microwork</b>
            <span className="small muted" style={{ display: 'block' }}>Preenche os campos sozinho. {pdf ? 'Ao salvar, abre a OS com o QR do cliente para imprimir.' : 'Opcional.'}</span>
          </span>
          {pdf && <span className="badge lime"><Printer size={13} /> QR na impressão</span>}
        </button>
        <input ref={fileRef} type="file" accept="application/pdf" hidden onChange={onPdf} />

        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <Field label="Nome do cliente" error={errors.customer_name}><input className={'input' + (errors.customer_name ? ' bad' : '')} value={f.customer_name} onChange={set('customer_name')} autoComplete="off" /></Field>
          <Field label="WhatsApp do cliente" error={errors.customer_phone} hint="DDD + número"><input className={'input' + (errors.customer_phone ? ' bad' : '')} value={f.customer_phone} onChange={set('customer_phone')} inputMode="tel" placeholder="(82) 99999-0000" /></Field>
          <Field label="Modelo da moto" error={errors.vehicle_model}>
            <input className={'input' + (errors.vehicle_model ? ' bad' : '')} value={f.vehicle_model} onChange={set('vehicle_model')} list="models" />
            <datalist id="models">{HONDA_MODELS.map((m) => <option key={m} value={m} />)}</datalist>
          </Field>
          <Field label="Placa"><input className="input" value={f.vehicle_plate} onChange={set('vehicle_plate')} style={{ textTransform: 'uppercase' }} /></Field>
          <Field label="Nº da OS" hint="Vazio = gera automático"><input className="input" value={f.number} onChange={set('number')} inputMode="numeric" /></Field>
          <Field label="KM"><input className="input" value={f.km} onChange={set('km')} inputMode="numeric" /></Field>
          <Field label="Previsão de entrega"><input className="input" type="datetime-local" value={f.promised_at} onChange={set('promised_at')} /></Field>
          <Field label="Mecânico">
            <select className="select input" value={f.mechanic} onChange={set('mechanic')}>
              <option value="">A definir</option>
              {mechanics.map((m) => <option key={m.id}>{m.name}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Reclamação / serviço pedido"><textarea className="textarea" value={f.complaint} onChange={set('complaint')} rows={3} /></Field>
        <label className="row small" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={f.consent_at_desk} onChange={set('consent_at_desk')} />
          Cliente concordou na recepção em receber atualizações. A primeira mensagem ainda pede o SIM dele.
        </label>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-light" onClick={close}>Cancelar</button>
          <button className="btn btn-dark" disabled={busy}>{busy ? 'Salvando…' : 'Criar OS'}</button>
        </div>
      </form>
    </Modal>
  )
}
