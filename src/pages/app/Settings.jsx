import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'motion/react'
import { ArrowUp, ArrowDown, Trash2, Plus, ShieldAlert, Download, Smartphone, Save, UserPlus } from 'lucide-react'
import { useSession } from '../../session.jsx'
import { useData, Seg, Field, Switch, useToast, ease, Modal } from '../../ui/ui.jsx'
import { listStages, updateStageDef, addStage, moveStage, deleteStage, updateOrg, listMembers, addMember, updateMember, removeMember, listOrders, toCSV, download, checkoutUrl } from '../../data/api.js'
import { isDemo, supabase } from '../../data/db.js'
import { PLANS, ROLES, ORG_TYPES, trialDaysLeft } from '../../core/schema.js'
import { DEFAULT_WINDOW } from '../../core/engine.js'

const TABS = [
  { value: 'empresa', label: 'Empresa' }, { value: 'etapas', label: 'Etapas' }, { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'equipe', label: 'Equipe' }, { value: 'plano', label: 'Plano' }, { value: 'integracoes', label: 'Integrações' }
]

export default function Settings() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('aba') || 'empresa'
  const Page = { empresa: Company, etapas: Stages, whatsapp: WhatsApp, equipe: Team, plano: Plan, integracoes: Integrations }[tab] || Company
  return (
    <div className="grid" style={{ gap: 18 }}>
      <div><h1 className="page-title">Configurações</h1><p className="page-sub">Ajuste o Noyma ao jeito da sua oficina.</p></div>
      <div style={{ overflowX: 'auto' }}><Seg value={tab} onChange={(v) => setParams({ aba: v })} options={TABS} /></div>
      <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease }}><Page /></motion.div>
    </div>
  )
}

function useOrgForm(fields) {
  const s = useSession()
  const [f, setF] = useState(() => Object.fromEntries(fields.map((k) => [k, s.org[k] ?? ''])))
  useEffect(() => { setF(Object.fromEntries(fields.map((k) => [k, s.org[k] ?? '']))) }, [s.org]) // eslint-disable-line react-hooks/exhaustive-deps
  return [f, setF, s]
}

function Company() {
  const toast = useToast()
  const [f, setF, s] = useOrgForm(['name', 'type', 'brand_color', 'wa_number'])
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  return (
    <form className="card col" style={{ gap: 16, maxWidth: 640 }} onSubmit={async (e) => { e.preventDefault(); await updateOrg(s.orgId, { ...f, wa_number: String(f.wa_number).replace(/\D/g, '') }); toast('Empresa salva') }}>
      <Field label="Nome da empresa"><input className="input" required value={f.name} onChange={set('name')} /></Field>
      <Field label="Tipo"><select className="input select" value={f.type} onChange={set('type')}>{Object.entries(ORG_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
      <Field label="Cor da marca" hint="Aparece no link do cliente"><div className="row"><input type="color" value={f.brand_color || '#a3e635'} onChange={set('brand_color')} style={{ width: 54, height: 46, border: 0, background: 'none', padding: 0 }} /><input className="input" value={f.brand_color} onChange={set('brand_color')} /></div></Field>
      <Field label="WhatsApp da loja (para o cliente falar com vocês)" hint="Com DDI: 5582999990000"><input className="input" inputMode="tel" value={f.wa_number} onChange={set('wa_number')} /></Field>
      <button className="btn btn-dark" style={{ alignSelf: 'flex-start' }}><Save size={16} /> Salvar</button>
    </form>
  )
}

function Stages() {
  const s = useSession()
  const toast = useToast()
  const { data: stages } = useData(() => listStages(s.orgId), [s.orgId])
  const [label, setLabel] = useState('')
  const [edit, setEdit] = useState(null)
  return (
    <div className="col" style={{ gap: 14, maxWidth: 820 }}>
      <p className="small muted">Escolha quais etapas o cliente vê, quais mensagens saem sozinhas e quais passam por revisão. Variáveis: {'{nome} {moto} {os} {link} {empresa} {nota} {previsao}'}</p>
      {(stages || []).map((st, i) => (
        <motion.div key={st.id} layout className="card" transition={{ type: 'spring', stiffness: 400, damping: 34 }}>
          <div className="row wrap">
            <input type="color" value={st.color} onChange={(e) => updateStageDef(st.id, { color: e.target.value })} aria-label="Cor" style={{ width: 30, height: 30, border: 0, padding: 0, background: 'none' }} />
            <input className="input grow" style={{ height: 40, minWidth: 160 }} defaultValue={st.label} onBlur={(e) => e.target.value.trim() && e.target.value !== st.label && updateStageDef(st.id, { label: e.target.value.trim() })} aria-label="Nome da etapa" />
            <label className="row small"><Switch on={st.visible} onChange={(v) => updateStageDef(st.id, { visible: v })} label="Cliente vê" /> Cliente vê</label>
            <label className="row small"><Switch on={st.auto} onChange={(v) => updateStageDef(st.id, { auto: v })} label="Envia sozinha" /> Envia sozinha</label>
            <div className="row" style={{ gap: 4 }}>
              <button className="icon-btn" style={{ width: 34, height: 34 }} disabled={i === 0} onClick={() => moveStage(s.orgId, st.id, -1)} aria-label="Subir"><ArrowUp size={14} /></button>
              <button className="icon-btn" style={{ width: 34, height: 34 }} disabled={i === stages.length - 1} onClick={() => moveStage(s.orgId, st.id, 1)} aria-label="Descer"><ArrowDown size={14} /></button>
              <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={() => deleteStage(s.orgId, st.id).then(() => toast('Etapa excluída')).catch((e) => toast(e.message, 'error'))} aria-label="Excluir"><Trash2 size={14} /></button>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" style={{ marginTop: 6, paddingLeft: 0 }} onClick={() => setEdit(edit === st.id ? null : st.id)}>{edit === st.id ? 'Fechar mensagem' : 'Editar mensagem'}</button>
          <AnimatePresence>
            {edit === st.id && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
                <textarea className="textarea" defaultValue={st.template} rows={3} onBlur={(e) => updateStageDef(st.id, { template: e.target.value }).then(() => toast('Mensagem salva'))} aria-label="Mensagem da etapa" />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      ))}
      <form className="row" onSubmit={async (e) => { e.preventDefault(); if (!label.trim()) return; await addStage(s.orgId, label.trim()); setLabel(''); toast('Etapa criada') }}>
        <input className="input" placeholder="Nova etapa (ex.: Aguardando vistoria)" value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Nova etapa" />
        <button className="btn btn-dark"><Plus size={16} /> Adicionar</button>
      </form>
    </div>
  )
}

const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
function WhatsApp() {
  const toast = useToast()
  const [f, setF, s] = useOrgForm(['wa_provider', 'send_window'])
  const win = { ...DEFAULT_WINDOW, ...(f.send_window || {}) }
  const setWin = (patch) => setF((x) => ({ ...x, send_window: { ...win, ...patch } }))
  const { data: session } = useData(async () => (!isDemo && f.wa_provider === 'baileys' ? (await supabase.from('wa_sessions').select('*').eq('org_id', s.orgId).maybeSingle()).data : null), [s.orgId, f.wa_provider])

  return (
    <div className="col" style={{ gap: 14, maxWidth: 760 }}>
      <div className="notice"><ShieldAlert size={18} style={{ flex: 'none', marginTop: 1 }} /><span><b>Use um chip dedicado</b> só para a oficina, nunca o número principal da loja. A conexão por QR code não é oficial e o WhatsApp pode banir o número. Para volume alto, use a <b>API oficial da Meta</b>: a troca é só de configuração.</span></div>
      <div className="card col" style={{ gap: 16 }}>
        <div className="card-title">Como enviar</div>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
          {[['simulator', 'Simulador', 'Para testar. Nada sai de verdade.'], ['baileys', 'Chip por QR code', 'Não oficial. Grátis. Risco de banimento.'], ['meta_cloud', 'API oficial (Meta)', 'Sem risco de banimento. Paga por mensagem.']].map(([k, t, d]) => (
            <button key={k} type="button" className={'chip' + (f.wa_provider === k ? ' on' : '')} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }} onClick={() => setF((x) => ({ ...x, wa_provider: k }))}>
              <b>{t}</b><span className="tiny" style={{ opacity: 0.7, fontWeight: 400 }}>{d}</span>
            </button>
          ))}
        </div>
        {f.wa_provider === 'baileys' && (
          <div className="card-flat row" style={{ background: '#fafaf7' }}>
            <Smartphone size={20} />
            <div className="small grow">
              {isDemo ? 'No modo demonstração não há servidor de WhatsApp. Com o Supabase configurado, ligue o servidor (pasta server/) e o QR code aparece aqui para ler com o celular do chip.' :
                session?.status === 'open' ? <>Conectado ao número <b>{session.phone}</b>.</> :
                session?.qr ? <><img src={session.qr} alt="QR code do WhatsApp" width="200" height="200" style={{ marginBottom: 8 }} />Abra o WhatsApp do chip → Aparelhos conectados → Conectar aparelho.</> :
                'Aguardando o servidor do WhatsApp gerar o QR code…'}
            </div>
          </div>
        )}
        {f.wa_provider === 'meta_cloud' && <p className="small muted">Preencha o token e o Phone Number ID como variáveis do servidor (META_TOKEN, META_PHONE_ID). Eles nunca ficam no navegador. Veja server/README.</p>}
      </div>
      <div className="card col" style={{ gap: 14 }}>
        <div className="card-title">Horário de envio</div>
        <p className="small muted">O que for marcado fora desse horário espera na fila. Respostas a SIM e SAIR saem na hora.</p>
        <div className="row wrap">
          <Field label="Início"><input className="input" type="time" value={win.start} onChange={(e) => setWin({ start: e.target.value })} /></Field>
          <Field label="Fim"><input className="input" type="time" value={win.end} onChange={(e) => setWin({ end: e.target.value })} /></Field>
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          {DAYS.map((d, i) => <button key={d} type="button" className={'chip' + (win.days.includes(i) ? ' on' : '')} style={{ padding: '8px 14px' }} onClick={() => setWin({ days: win.days.includes(i) ? win.days.filter((x) => x !== i) : [...win.days, i].sort() })}>{d}</button>)}
        </div>
      </div>
      <button className="btn btn-dark" style={{ alignSelf: 'flex-start' }} onClick={async () => { await updateOrg(s.orgId, { wa_provider: f.wa_provider, send_window: win }); toast('WhatsApp salvo') }}><Save size={16} /> Salvar</button>
    </div>
  )
}

function Team() {
  const s = useSession()
  const toast = useToast()
  const { data: members } = useData(() => listMembers(s.orgId), [s.orgId])
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ name: '', email: '', role: 'mechanic', password: '' })
  const limit = PLANS[s.plan]?.users || 3
  async function add(e) {
    e.preventDefault()
    try {
      if ((members || []).length >= limit) throw new Error(`O plano ${PLANS[s.plan].label} permite até ${limit} usuários`)
      await addMember(s.orgId, f); setOpen(false); setF({ name: '', email: '', role: 'mechanic', password: '' }); toast('Pessoa adicionada')
    } catch (err) { toast(err.message, 'error') }
  }
  return (
    <div className="card" style={{ maxWidth: 820 }}>
      <div className="row between"><div><div className="card-title">Equipe</div><div className="card-sub">{(members || []).length} de {limit} usuários no plano</div></div><button className="btn btn-dark btn-sm" onClick={() => setOpen(true)}><UserPlus size={15} /> Adicionar</button></div>
      <div className="col" style={{ marginTop: 14 }}>
        {(members || []).map((m) => (
          <div key={m.id} className="row wrap" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
            <span className="avatar sm">{m.name?.[0]}</span>
            <span className="grow"><b className="small">{m.name}</b><span className="tiny muted" style={{ display: 'block' }}>{m.email}</span></span>
            <select className="input select" style={{ height: 36, width: 150 }} disabled={m.role === 'owner' || m.user_id === s.user.id} value={m.role} onChange={(e) => updateMember(m.id, { role: e.target.value })} aria-label="Papel">
              {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k} disabled={k === 'owner'}>{v}</option>)}
            </select>
            {m.role !== 'owner' && m.user_id !== s.user.id && <button className="icon-btn" style={{ width: 36, height: 36 }} onClick={() => removeMember(m.id).then(() => toast('Removido'))} aria-label="Remover"><Trash2 size={14} /></button>}
          </div>
        ))}
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Adicionar pessoa">
        <form className="col" style={{ gap: 14 }} onSubmit={add}>
          <Field label="Nome"><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="E-mail"><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Papel"><select className="input select" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{Object.entries(ROLES).filter(([k]) => k !== 'owner').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          {isDemo ? <Field label="Senha inicial" hint="A pessoa entra com este e-mail e senha"><input className="input" type="password" minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
            : <p className="tiny muted">A pessoa precisa criar a conta no Noyma com este e-mail antes.</p>}
          <button className="btn btn-dark">Adicionar</button>
        </form>
      </Modal>
    </div>
  )
}

function Plan() {
  const s = useSession()
  const toast = useToast()
  const days = trialDaysLeft(s.org)
  const late = s.org.subscription_status === 'late'
  async function subscribe(k) {
    const url = await checkoutUrl(k, s.orgId)
    if (url) return window.open(url, '_blank', 'noopener')
    if (!isDemo) return toast('Pagamento ainda não configurado. Fale com o suporte.', 'error')
    await updateOrg(s.orgId, { plan: k, subscription_status: k === 'free' ? 'none' : 'active' })
    toast(`Plano ${PLANS[k].label} ativado (demonstração)`)
  }
  return (
    <div className="col" style={{ gap: 14 }}>
      {days != null && (
        <div className={'notice' + (days > 0 ? ' info' : '')}>
          <span>{days > 0 ? <>Você está no <b>teste grátis do Pro</b>: faltam <b>{days} {days === 1 ? 'dia' : 'dias'}</b>. Assine para não voltar ao limite do Grátis.</> : <>Seu teste acabou e a empresa está no <b>Grátis</b> (10 mensagens por dia). Assine para voltar ao Pro.</>}</span>
        </div>
      )}
      {late && <div className="notice"><span>O pagamento da assinatura está <b>atrasado</b>. Atualize o cartão no e-mail da Cakto para não perder o plano.</span></div>}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14 }}>
        {Object.entries(PLANS).map(([k, p]) => {
          const current = k === s.plan
          const paid = k === s.org.plan && k !== 'free'
          return (
            <div key={k} className={current ? 'card-dark' : 'card'} style={{ position: 'relative' }}>
              <div className="row between"><b>{p.label}</b>{current && <span className="badge lime">{paid ? 'Assinado' : days > 0 && k === 'pro' ? 'Em teste' : 'Atual'}</span>}</div>
              <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-.04em', margin: '12px 0 4px' }}>R${p.price}<span className="small" style={{ opacity: 0.6, fontWeight: 400 }}>/mês</span></div>
              <p className="small" style={{ opacity: 0.75 }}>{p.dailyMessages} mensagens/dia · {p.users} usuários</p>
              {k !== 'free' && !paid && s.canManage && (
                <button className={'btn btn-sm ' + (current ? 'btn-lime' : 'btn-dark')} style={{ marginTop: 16 }} onClick={() => subscribe(k)}>Assinar {p.label}</button>
              )}
            </div>
          )
        })}
      </div>
      <p className="tiny muted">Pagamento mensal pela Cakto (cartão ou Pix). O plano é liberado sozinho assim que o pagamento é aprovado. Para cancelar, use o e-mail da Cakto.</p>
    </div>
  )
}

function Integrations() {
  const toast = useToast()
  const [f, setF, s] = useOrgForm(['webhook_url'])
  async function exportOrders() {
    const orders = await listOrders(s.orgId)
    download(`os-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(orders, [
      { label: 'OS', get: (o) => o.number }, { label: 'Cliente', get: (o) => o.customer?.name }, { label: 'WhatsApp', get: (o) => o.customer?.phone },
      { label: 'Moto', get: (o) => o.vehicle?.model }, { label: 'Placa', get: (o) => o.vehicle?.plate }, { label: 'Etapa', get: (o) => o.stage?.label },
      { label: 'Abertura', get: (o) => o.created_at }, { label: 'Entrega', get: (o) => o.closed_at || '' }, { label: 'Mecânico', get: (o) => o.mechanic }
    ]))
  }
  return (
    <div className="col" style={{ gap: 14, maxWidth: 760 }}>
      <div className="card col" style={{ gap: 12 }}>
        <div className="card-title">Exportar dados</div>
        <p className="small muted">Planilha para importar em outro CRM (Kommo, RD Station, Pós-Venda…). Abre direto no Excel.</p>
        <div className="row wrap"><button className="btn btn-light" onClick={exportOrders}><Download size={16} /> Exportar OS</button><a className="btn btn-light" href="/app/clientes"><Download size={16} /> Exportar clientes (em Clientes)</a></div>
      </div>
      <form className="card col" style={{ gap: 12 }} onSubmit={async (e) => { e.preventDefault(); if (f.webhook_url && !/^https:\/\//.test(f.webhook_url)) return toast('Use um endereço https://', 'error'); await updateOrg(s.orgId, { webhook_url: f.webhook_url }); toast('Webhook salvo') }}>
        <div className="card-title">Webhook</div>
        <p className="small muted">O servidor do Noyma envia um POST em JSON a cada evento (OS criada, etapa, mensagem, orçamento, NPS). Use para sincronizar com outro CRM.</p>
        <Field label="URL (https)"><input className="input" type="url" placeholder="https://seu-crm.com/webhooks/noyma" value={f.webhook_url} onChange={(e) => setF({ webhook_url: e.target.value })} /></Field>
        <button className="btn btn-dark" style={{ alignSelf: 'flex-start' }}><Save size={16} /> Salvar</button>
      </form>
    </div>
  )
}
