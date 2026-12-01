import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowRight, FlaskConical } from 'lucide-react'
import { Field, GlassWave, Seg, useToast, ease } from '../../ui/ui.jsx'
import { signIn, signUp, createOrg } from '../../data/api.js'
import { seedDemo } from '../../data/seed.js'
import { isDemo } from '../../data/db.js'
import { useSession } from '../../session.jsx'

export default function Auth({ mode }) {
  const s = useSession()
  const navigate = useNavigate()
  const loc = useLocation()
  const toast = useToast()
  const onlyCompany = mode === 'signup' && s.user && !s.org
  const [f, setF] = useState({ name: '', email: '', password: '', company: '', orgType: 'dealership' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  async function submit(e) {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      if (onlyCompany) await createOrg({ name: f.company, type: f.orgType }, s.user)
      else if (mode === 'login') await signIn(f)
      else {
        if (!f.company.trim()) throw new Error('Informe o nome da empresa')
        await signUp(f)
      }
      await s.refresh()
      navigate(loc.state?.from || '/app', { replace: true })
    } catch (e2) {
      setErr(e2.message)
    } finally { setBusy(false) }
  }

  async function demo() {
    setBusy(true)
    await seedDemo()
    await s.refresh()
    toast('Bem-vindo à demonstração')
    navigate('/app')
  }

  const title = onlyCompany ? 'Agora, sua empresa' : mode === 'login' ? 'Bem-vindo de volta' : 'Crie sua conta grátis'
  return (
    <div className="auth">
      <div className="auth-form">
        <Link to="/"><img src="/logo.png" alt="Noyma" height="32" style={{ height: 32, width: 'auto' }} /></Link>
        <motion.form onSubmit={submit} className="col" style={{ gap: 16, marginTop: 'auto', marginBottom: 'auto', width: '100%', maxWidth: 400 }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease }}>
          <h1 style={{ fontSize: 36 }}>{title}</h1>
          <p className="muted" style={{ fontSize: 14.5, marginBottom: 8 }}>{mode === 'login' ? 'Entre para acompanhar suas OS.' : 'Plano grátis com 10 mensagens por dia. Sem cartão.'}</p>
          {mode === 'signup' && !onlyCompany && <Field label="Seu nome"><input className="input" required value={f.name} onChange={set('name')} autoComplete="name" /></Field>}
          {!onlyCompany && <Field label="E-mail"><input className="input" type="email" required value={f.email} onChange={set('email')} autoComplete="email" /></Field>}
          {!onlyCompany && <Field label="Senha" hint={mode === 'signup' ? 'Mínimo de 8 caracteres' : null}><input className="input" type="password" required minLength={mode === 'signup' ? 8 : 1} value={f.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></Field>}
          {mode === 'signup' && (<>
            <Field label="Nome da empresa"><input className="input" required value={f.company} onChange={set('company')} placeholder="Ex.: Alagoas Motos" /></Field>
            <div className="field"><span>Tipo de empresa</span>
              <Seg value={f.orgType} onChange={(v) => setF((x) => ({ ...x, orgType: v }))} options={[{ value: 'dealership', label: 'Concessionária / oficina' }, { value: 'protection', label: 'Proteção veicular' }]} />
            </div>
          </>)}
          {err && <motion.div className="notice" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} role="alert">{err}</motion.div>}
          <button className="btn btn-dark btn-lg" disabled={busy} style={{ marginTop: 6 }}>{busy ? 'Aguarde…' : mode === 'login' ? 'Entrar' : 'Criar conta'} <ArrowRight size={18} /></button>
          {isDemo && <button type="button" className="btn btn-light" onClick={demo} disabled={busy}><FlaskConical size={16} /> Entrar na demonstração</button>}
          {!onlyCompany && (
            <p className="small muted" style={{ textAlign: 'center' }}>
              {mode === 'login' ? <>Não tem conta? <Link to="/criar-conta" style={{ color: '#111', fontWeight: 500 }}>Criar grátis</Link></> : <>Já tem conta? <Link to="/entrar" style={{ color: '#111', fontWeight: 500 }}>Entrar</Link></>}
            </p>
          )}
        </motion.form>
        <p className="tiny muted">Ao criar a conta você concorda em enviar mensagens só para clientes que autorizaram.</p>
      </div>
      <div className="auth-art">
        <GlassWave style={{ inset: 0 }} />
        <motion.div className="auth-quote" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease, delay: 0.2 }}>
          <span className="badge lime">Rastreio da OS 48210</span>
          <h2 style={{ fontSize: 30, marginTop: 14, color: '#111' }}>"Sua CG 160 está pronta para retirada."</h2>
          <p className="small" style={{ marginTop: 10, color: '#3a3a3a' }}>Enviado sozinho às 16:42, com foto e link.</p>
        </motion.div>
      </div>
    </div>
  )
}
