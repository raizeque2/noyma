import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check, CheckCircle2, MessageCircle, Route, ShieldCheck, Link2, Users, Camera, ChevronDown, Wrench, Bell, Search, Plus, LayoutGrid } from 'lucide-react'
import { GlassWave, Reveal, Moto, ease, spring, Sparkline } from '../../ui/ui.jsx'
import { useSession } from '../../session.jsx'
import { seedDemo } from '../../data/seed.js'
import { isDemo } from '../../data/db.js'
import { PLANS } from '../../core/schema.js'

const TABS = [
  { id: 'track', label: 'Rastreio por link' },
  { id: 'wa', label: 'WhatsApp automático' },
  { id: 'board', label: 'Painel da oficina' },
  { id: 'quote', label: 'Orçamento no link' },
  { id: 'crm', label: 'CRM do cliente' },
  { id: 'links', label: 'Conexões' }
]

export default function Landing() {
  const navigate = useNavigate()
  const s = useSession()
  const [tab, setTab] = useState(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const t = setInterval(() => setTab((x) => (x + 1) % TABS.length), 5000)
    return () => clearInterval(t)
  }, [tab])

  async function demo() {
    setBusy(true)
    if (isDemo) await seedDemo()
    await s.refresh()
    navigate(s.user || isDemo ? '/app' : '/entrar')
  }

  return (
    <div style={{ overflowX: 'hidden' }}>
      <Nav onDemo={demo} />

      {/* HERO */}
      <section className="lp-wrap" style={{ paddingTop: 56 }}>
        <motion.h1 className="lp-h1" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease }}>
          Sua oficina avisa<br />o cliente. Sozinha.
        </motion.h1>
        <motion.p className="lp-lead" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease, delay: 0.1 }}>
          Cada etapa da moto vira uma mensagem no WhatsApp e um link de rastreio, como entrega de encomenda. O cliente aprova o orçamento pelo celular e para de ligar perguntando "e aí, ficou pronta?".
        </motion.p>
        <motion.div className="row wrap" style={{ gap: 12, marginTop: 30 }} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease, delay: 0.2 }}>
          <Link to="/criar-conta" className="btn btn-dark btn-lg">Testar 7 dias grátis <ArrowRight size={18} /></Link>
          <button className="btn btn-light btn-lg" onClick={demo} disabled={busy}>{busy ? 'Abrindo…' : 'Ver demonstração'}</button>
        </motion.div>
        <motion.p className="small muted" style={{ marginTop: 14 }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }}>7 dias do plano Pro grátis. Sem cartão de crédito.</motion.p>
      </section>

      <section style={{ position: 'relative', marginTop: 56 }}>
        <GlassWave className="lp-hero-wave" style={{ inset: '-40px 0 0 0' }} />
        <div className="lp-wrap" style={{ position: 'relative' }}>
          <div className="lp-tabs" role="tablist">
            {TABS.map((t, i) => (
              <button key={t.id} role="tab" aria-selected={tab === i} className={tab === i ? 'on' : ''} onClick={() => setTab(i)}>
                {t.label}
                <span className="lp-tab-bar">{tab === i && <motion.i key={tab} initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 5, ease: 'linear' }} />}</span>
              </button>
            ))}
          </div>
          <motion.div className="lp-frame" initial={{ opacity: 0, y: 60 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.1, ease, delay: 0.25 }}>
            <FrameChrome />
            <div className="lp-frame-body">
              <AnimatePresence mode="wait">
                <motion.div key={tab} initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }} transition={{ duration: 0.5, ease }} style={{ height: '100%' }}>
                  {[<TrackMock key="a" />, <ChatMock key="b" />, <BoardMock key="c" />, <QuoteMock key="d" />, <CrmMock key="e" />, <LinksMock key="f" />][tab]}
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </section>

      {/* TRÊS PILARES */}
      <section className="lp-wrap lp-three">
        {[
          ['Cliente informado', 'Mensagem em cada etapa, com foto e previsão. Sem ninguém precisar lembrar de avisar.'],
          ['Equipe sem retrabalho', 'O mecânico toca um botão, tira a foto e dita a nota. O resto é automático.'],
          ['Número protegido', 'Pedido de autorização, SAIR respeitado, horário comercial e limite diário.']
        ].map(([t, d], i) => (
          <Reveal key={t} delay={i * 0.08}>
            <h3 style={{ fontSize: 17, letterSpacing: '-.02em' }}>{t}</h3>
            <p className="muted" style={{ fontSize: 14, marginTop: 8, lineHeight: 1.6 }}>{d}</p>
          </Reveal>
        ))}
      </section>

      {/* PARA QUEM */}
      <section className="lp-cases">
        {[
          ['Concessionárias', '#1a2e05', 'cg-160-titan'],
          ['Proteção veicular', '#0c1a2e', 'xre-300-sahara'],
          ['Oficinas multimarca', '#2e1a05', 'nxr-160-bros'],
          ['Redes com várias lojas', '#1f1f1f', 'pcx-160'],
          ['Pós-venda e revisões', '#052e1a', 'biz-125']
        ].map(([t, c, m], i) => (
          <Reveal key={t} delay={i * 0.06} className="lp-case" style={{ background: `radial-gradient(120% 90% at 80% 10%, ${c}cc, #0b0b0b 70%)` }}>
            <Moto model={m} className="lp-case-moto" />
            <h3>{t}</h3>
          </Reveal>
        ))}
      </section>

      {/* RECURSOS */}
      <section id="recursos" className="lp-wrap" style={{ paddingTop: 110 }}>
        <Reveal style={{ textAlign: 'center' }}>
          <span className="tag">Recursos</span>
          <h2 className="lp-h2" style={{ marginTop: 18 }}>Tudo que a oficina precisa para dar retorno</h2>
          <p className="muted" style={{ maxWidth: 560, margin: '14px auto 0', lineHeight: 1.6 }}>Da recepção da moto à pesquisa de satisfação: um fluxo só, pensado para o balcão e para o celular do mecânico.</p>
        </Reveal>

        <Feature tag="Rastreio" title="Um link por OS, como rastreio de entrega" text="O cliente abre sem login e vê a etapa atual, a linha do tempo, as fotos, a previsão e o mecânico responsável. Só aparece o primeiro nome e a placa mascarada."
          bullets={['Linha do tempo com fotos', 'Previsão de entrega', 'Link expira após a entrega', 'Revogável a qualquer momento', 'QR impresso na OS', 'Sem login para o cliente']}>
          <TrackMock compact />
        </Feature>
        <Feature tag="WhatsApp" title="Mensagens que saem sozinhas, do jeito certo" text="Cada etapa tem seu texto. Você escolhe o que sai direto e o que passa por revisão. O cliente autoriza com SIM, sai com SAIR, e o NPS chega no final."
          bullets={['Autorização na 1ª mensagem', 'SAIR respeitado na hora', 'Só em horário comercial', 'Limite diário por plano', 'Revisão antes de enviar', 'NPS de 0 a 10']}>
          <ChatMock compact />
        </Feature>
        <Feature tag="Oficina" title="Feito para a mão suja de graxa" text="No celular do mecânico: um toque na etapa, a câmera abre, a nota é ditada por voz. O consultor acompanha tudo no quadro, em tempo real."
          bullets={['Quadro por etapas', 'Foto direto da câmera', 'Nota ditada por voz', 'Leitura do PDF do Microwork', 'Etapas personalizadas', 'Funciona como app (PWA)']}>
          <BoardMock compact />
        </Feature>
        <Feature tag="Conexões" title="Concessionária e proteção, conectadas" text="Conecte sua empresa a parceiros com um código. Encaminhe a OS quando a moto muda de mãos e escolha quem fala com o cliente."
          bullets={['Convite por código', 'OS encaminhada com histórico', 'Quem fala com o cliente, por OS', 'Cada empresa com seu WhatsApp', 'CRM próprio + exportação', 'Webhook para outro CRM']}>
          <LinksMock compact />
        </Feature>
      </section>

      {/* COMO FUNCIONA */}
      <section id="como" className="lp-wrap" style={{ paddingTop: 110 }}>
        <Reveal style={{ textAlign: 'center' }}>
          <span className="tag">Como funciona</span>
          <h2 className="lp-h2" style={{ marginTop: 18 }}>Quatro passos, nenhuma ligação</h2>
        </Reveal>
        <div className="lp-steps">
          {[
            [Wrench, 'Abra a OS', 'Digite ou suba o PDF do Microwork.'],
            [MessageCircle, 'Cliente autoriza', 'Ele responde SIM no WhatsApp.'],
            [Camera, 'Atualize a etapa', 'Botão, foto e nota por voz.'],
            [CheckCircle2, 'Entregue e avalie', 'Mensagem final e nota de 0 a 10.']
          ].map(([I, t, d], i) => (
            <Reveal key={t} delay={i * 0.08} className="card lp-step">
              <span className="lp-step-n">{String(i + 1).padStart(2, '0')}</span>
              <I size={22} />
              <h3 style={{ fontSize: 18, marginTop: 18 }}>{t}</h3>
              <p className="muted small" style={{ marginTop: 6 }}>{d}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* PLANOS */}
      <section id="planos" className="lp-wrap" style={{ paddingTop: 110 }}>
        <Reveal style={{ textAlign: 'center' }}>
          <span className="tag">Planos</span>
          <h2 className="lp-h2" style={{ marginTop: 18 }}>Mensalidade fixa. Teste 7 dias grátis.</h2>
          <p className="muted" style={{ marginTop: 12 }}>Sem fidelidade e sem cartão para testar. Pague só se fizer sentido para a sua oficina.</p>
        </Reveal>
        <div className="lp-plans">
          {Object.entries(PLANS).map(([k, p], i) => (
            <Reveal key={k} delay={i * 0.08} className={'lp-plan' + (k === 'pro' ? ' hot' : '')}>
              {k === 'pro' && <GlassWave style={{ inset: 0, opacity: 0.55 }} />}
              <div style={{ position: 'relative' }}>
                <div className="row between"><b>{p.label}</b>{k === 'pro' && <span className="badge lime">Mais escolhido</span>}</div>
                <div style={{ fontSize: 44, fontWeight: 600, letterSpacing: '-.04em', margin: '18px 0 2px' }}>{p.price ? `R$${p.price}` : 'R$0'}<span style={{ fontSize: 14, fontWeight: 400, opacity: 0.6 }}>/mês</span></div>
                <div className="small" style={{ opacity: 0.7 }}>{k === 'free' ? 'Para testar com a sua loja' : k === 'pro' ? 'Para a oficina que roda todo dia' : 'Para redes e proteções'}</div>
                <ul className="lp-list">
                  <li><Check size={16} /> {p.dailyMessages.toLocaleString('pt-BR')} mensagens por dia</li>
                  <li><Check size={16} /> Até {p.users} usuários</li>
                  <li><Check size={16} /> Link de rastreio ilimitado</li>
                  <li><Check size={16} /> {k === 'free' ? 'CRM básico' : 'CRM + exportação + webhook'}</li>
                  {k !== 'free' && <li><Check size={16} /> Conexões com parceiros</li>}
                  {k === 'rede' && <li><Check size={16} /> API oficial do WhatsApp (Meta)</li>}
                </ul>
                <Link to="/criar-conta" className={'btn ' + (k === 'pro' ? 'btn-lime' : 'btn-dark')} style={{ width: '100%', marginTop: 22 }}>{k === 'free' ? 'Começar grátis' : 'Testar 7 dias grátis'}</Link>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="lp-wrap" style={{ paddingTop: 110, maxWidth: 860 }}>
        <Reveal style={{ textAlign: 'center', marginBottom: 30 }}>
          <span className="tag">Perguntas</span>
          <h2 className="lp-h2" style={{ marginTop: 18 }}>Perguntas frequentes</h2>
        </Reveal>
        <Faq />
      </section>

      {/* CTA */}
      <section className="lp-wrap" style={{ paddingTop: 110, paddingBottom: 40 }}>
        <Reveal className="lp-cta">
          <GlassWave style={{ inset: 0, opacity: 0.9 }} />
          <div style={{ position: 'relative', maxWidth: 560 }}>
            <h2 className="lp-h2" style={{ color: '#fff' }}>Teste hoje com a sua oficina</h2>
            <p style={{ color: 'rgba(255,255,255,.75)', marginTop: 14, lineHeight: 1.6 }}>7 dias do Pro grátis, sem cartão. Em 5 minutos sua primeira OS já avisa o cliente.</p>
            <div className="row wrap" style={{ marginTop: 26 }}>
              <Link to="/criar-conta" className="btn btn-lime btn-lg">Começar meu teste grátis <ArrowRight size={18} /></Link>
              <button className="btn btn-lg" style={{ background: 'rgba(255,255,255,.12)', color: '#fff' }} onClick={demo}>Ver demonstração</button>
            </div>
          </div>
        </Reveal>
        <footer className="row between wrap small muted" style={{ padding: '36px 4px 10px' }}>
          <span className="row"><img src="/icon.svg" width="26" height="20" alt="" /> Noyma © {new Date().getFullYear()}</span>
          <span>Feito para oficinas de motos do Brasil</span>
        </footer>
      </section>
    </div>
  )
}

function Nav({ onDemo }) {
  const [open, setOpen] = useState(false)
  return (
    <header className="lp-nav">
      <div className="lp-wrap row between" style={{ height: 76 }}>
        <Link to="/" aria-label="Noyma"><img src="/logo.png" alt="Noyma" style={{ height: 34, width: 'auto' }} /></Link>
        <nav className="row hide-sm" style={{ gap: 26, fontSize: 14.5, color: '#555' }}>
          <a href="#recursos">Recursos</a><a href="#como">Como funciona</a><a href="#planos">Planos</a><a href="#faq">Perguntas</a>
        </nav>
        <div className="row">
          <Link to="/entrar" className="btn btn-ghost hide-sm">Entrar</Link>
          <Link to="/criar-conta" className="btn btn-dark">Começar</Link>
          <button className="icon-btn lp-burger" aria-label="Menu" onClick={() => setOpen(!open)}><LayoutGrid size={18} /></button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div className="lp-wrap" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
            <div className="col" style={{ padding: '6px 0 18px' }} onClick={() => setOpen(false)}>
              <a href="#recursos">Recursos</a><a href="#como">Como funciona</a><a href="#planos">Planos</a><a href="#faq">Perguntas</a>
              <Link to="/entrar">Entrar</Link>
              <button className="btn btn-light" onClick={onDemo}>Ver demonstração</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}

function Feature({ tag, title, text, bullets, children }) {
  return (
    <Reveal className="lp-feature">
      <span className="tag">{tag}</span>
      <h3 style={{ fontSize: 'clamp(22px, 3vw, 28px)', marginTop: 14 }}>{title}</h3>
      <p className="muted" style={{ marginTop: 10, maxWidth: 760, lineHeight: 1.6, fontSize: 14.5 }}>{text}</p>
      <div className="lp-bullets">{bullets.map((b) => <span key={b} className="row small"><CheckCircle2 size={16} /> {b}</span>)}</div>
      <div className="lp-feature-visual">{children}</div>
    </Reveal>
  )
}

const FAQ = [
  ['Como funciona o teste grátis?', 'Ao criar a conta você ganha 7 dias do plano Pro, sem cartão. No fim do teste, assine o Pro ou o Rede com mensalidade fixa (cartão ou Pix, pela Cakto) ou continue no Grátis, com 10 mensagens por dia. Nada é apagado.'],
  ['Preciso da API oficial do WhatsApp?', 'Não para começar. O Noyma conecta um número seu lendo um QR code, como o WhatsApp Web. Esse modo não é oficial e o WhatsApp pode banir o número, principalmente com envio em massa. Por isso recomendamos um chip dedicado só para a oficina e, quando o volume crescer, a API oficial da Meta. A troca é só de configuração.'],
  ['Como o Noyma protege o meu número?', 'A primeira mensagem pede autorização (SIM). Quem responde SAIR nunca mais recebe. As mensagens saem só em horário comercial, com limite diário e intervalo entre envios, e só para quem deixou a moto na oficina.'],
  ['E a LGPD?', 'O cliente autoriza pelo próprio WhatsApp e o registro fica guardado. O link público mostra só o primeiro nome, a placa mascarada e as etapas que você escolheu mostrar, e expira depois da entrega.'],
  ['Funciona com o Microwork?', 'Sim. Você sobe o PDF da OS e os campos são preenchidos sozinhos. O QR code do rastreio é carimbado na OS para imprimir.'],
  ['O mecânico precisa instalar algo?', 'Não. Ele abre o Noyma no navegador do celular e pode adicionar à tela inicial como um app.'],
  ['Posso integrar com outro CRM?', 'Sim. Exporte clientes e OS em planilha ou configure um webhook que recebe cada evento.']
]
function Faq() {
  const [open, setOpen] = useState(0)
  return (
    <div className="col" style={{ gap: 10 }}>
      {FAQ.map(([q, a], i) => (
        <div key={q} className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="row between" style={{ width: '100%', border: 0, background: 'none', padding: '20px 22px', cursor: 'pointer', textAlign: 'left', fontWeight: 500, fontSize: 15.5 }}>
            {q}
            <motion.span animate={{ rotate: open === i ? 180 : 0 }} transition={spring}><ChevronDown size={18} /></motion.span>
          </button>
          <AnimatePresence initial={false}>
            {open === i && (
              <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} transition={{ duration: 0.35, ease }}>
                <p className="muted" style={{ padding: '0 22px 20px', lineHeight: 1.65, fontSize: 14.5 }}>{a}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  )
}

// ---------------- Mockups ----------------
function FrameChrome() {
  return (
    <div className="lp-chrome">
      <div className="lp-mini-rail"><img src="/icon-light.svg" width="30" height="22" alt="" style={{ margin: "0 4px" }} /><i><Plus size={14} /></i><i className="on"><LayoutGrid size={14} /></i><i><Wrench size={14} /></i><i><Users size={14} /></i><i><MessageCircle size={14} /></i></div>
      <div className="row between grow" style={{ paddingLeft: 12 }}>
        <div className="row"><span className="tag" style={{ height: 32 }}>Alagoas Motos</span><span className="tag hide-sm" style={{ height: 32 }}><Route size={13} /> OS 48210</span></div>
        <div className="row"><span className="icon-btn" style={{ width: 32, height: 32 }}><Search size={14} /></span><span className="icon-btn" style={{ width: 32, height: 32 }}><Bell size={14} /></span><span className="btn btn-dark btn-sm">Nova OS</span></div>
      </div>
    </div>
  )
}

const MOCK_STEPS = ['Recebida', 'Diagnóstico', 'Em serviço', 'Teste e lavagem', 'Pronta']
function TrackMock({ compact }) {
  return (
    <div className="mock-grid" style={{ gridTemplateColumns: compact ? '1fr' : 'minmax(0,1.1fr) minmax(0,.9fr)' }}>
      <div className="card" style={{ padding: 26 }}>
        <div className="row between"><span className="tag">OS 48210</span><span className="badge lime">Em serviço</span></div>
        <h3 style={{ fontSize: 'clamp(26px,4vw,40px)', marginTop: 18 }}>Olá, Marcos 👋</h3>
        <p className="muted small" style={{ marginTop: 6 }}>Sua CG 160 Titan · QLE-***2</p>
        <div className="stepper" style={{ marginTop: 22 }}>{MOCK_STEPS.map((s, i) => <i key={s} className={i < 2 ? 'done' : i === 2 ? 'now' : ''} />)}</div>
        <div className="row between tiny muted" style={{ marginTop: 8 }}><span>Recebida</span><span>Pronta</span></div>
        <div className="timeline" style={{ marginTop: 24 }}>
          {[['Em serviço', 'Troca de óleo e regulagem de freio.', 'current'], ['Em diagnóstico', 'Verificando ruído na suspensão.', 'done'], ['Recebida', 'OS aberta por Paula.', 'done']].map(([t, n, c]) => (
            <div key={t} className={'tl-item ' + c}><i className="tl-dot" /><b style={{ fontSize: 14 }}>{t}</b><p className="small muted">{n}</p></div>
          ))}
        </div>
      </div>
      {!compact && (
        <div className="col" style={{ gap: 14 }}>
          <div className="card-dark" style={{ minHeight: 170 }}>
            <GlassWave style={{ inset: 0, opacity: 0.7 }} />
            <div style={{ position: 'relative' }}>
              <div className="small" style={{ opacity: 0.7 }}>Previsão de entrega</div>
              <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-.04em', marginTop: 8 }}>Hoje, 17h</div>
              <span className="btn btn-sm" style={{ background: '#fff', color: '#111', marginTop: 14 }}><MessageCircle size={14} /> Falar no WhatsApp</span>
            </div>
          </div>
          <div className="card row"><Moto model="cg-160-titan" style={{ width: 120, height: 70, objectFit: 'contain' }} /><div><b className="small">Mecânico</b><p className="small muted">Diego · 8 anos de Honda</p></div></div>
        </div>
      )}
    </div>
  )
}

function ChatMock({ compact }) {
  const msgs = [
    ['them', 'Olá, Marcos! Aqui é a Alagoas Motos. Recebemos sua CG 160 Titan (OS 48210).\n\nQuer receber as atualizações por aqui?', true],
    ['me', 'Sim, quero'],
    ['them', 'Combinado! Você vai receber cada etapa por aqui. Para parar, é só mandar SAIR.'],
    ['them', 'Marcos, a sua CG 160 Titan está em serviço agora. Troca de óleo e regulagem de freio.']
  ]
  return (
    <div className="mock-grid" style={{ gridTemplateColumns: compact ? '1fr' : 'minmax(0,.9fr) minmax(0,1.1fr)', alignItems: 'center' }}>
      <div className="phone" style={{ maxWidth: 320 }}>
        <div className="phone-screen" style={{ height: 440 }}>
          <div className="phone-head"><span className="avatar sm" style={{ background: '#111', color: '#fff' }}>A</span><div><b className="small">Alagoas Motos</b><div className="tiny muted">online</div></div></div>
          <div className="phone-body">
            {msgs.map(([who, t, btns], i) => (
              <motion.div key={i} className={'bubble ' + who} initial={{ opacity: 0, y: 10, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.3 + i * 0.5, ...spring }}>
                {t}
                {btns && <div className="wa-btns"><button>Sim, quero</button><button>Sair</button></div>}
                <time>10:{12 + i}</time>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
      {!compact && (
        <div className="col" style={{ gap: 12 }}>
          {[['Autorização', 'Pedido de SIM na primeira mensagem', 'lime'], ['SAIR', 'Bloqueio imediato e confirmação', 'red'], ['Horário', 'Seg a sáb, 8h às 18h', ''], ['Limite', '10 mensagens por dia no plano grátis', 'amber']].map(([t, d, c], i) => (
            <Reveal key={t} delay={i * 0.06} className="card row between"><div><b className="small">{t}</b><p className="small muted">{d}</p></div><span className={'badge ' + c}>ativo</span></Reveal>
          ))}
        </div>
      )}
    </div>
  )
}

function BoardMock() {
  const lanes = [['Diagnóstico', '#60a5fa', ['CB 300F Twister']], ['Em serviço', '#a3e635', ['CG 160 Titan', 'PCX 160']], ['Teste e lavagem', '#34d399', ['XRE 300 Sahara']], ['Pronta', '#22c55e', ['Elite 125']]]
  return (
    <div className="board" style={{ gridAutoColumns: 'minmax(200px,1fr)' }}>
      {lanes.map(([l, c, items], li) => (
        <div key={l} className="lane" style={{ minHeight: 0 }}>
          <div className="lane-head"><i className="dot" style={{ background: c }} />{l}<span className="lane-count">{items.length}</span></div>
          {items.map((m, i) => (
            <motion.div key={m} className="os-card" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + li * 0.08 + i * 0.05, ...spring }}>
              <div className="row"><Moto model={m} /><div className="grow"><b className="small truncate" style={{ display: 'block' }}>{m}</b><span className="tiny muted">OS 4821{li + i}</span></div></div>
              <div className="row between" style={{ marginTop: 10 }}><span className="tiny muted">há {li + 1} h</span><span className="badge green tiny">WhatsApp ✓</span></div>
            </motion.div>
          ))}
        </div>
      ))}
    </div>
  )
}

function QuoteMock() {
  const items = [['Kit relação', 289.9, true], ['Pastilha de freio', 64.5, true], ['Mão de obra', 120, true]]
  return (
    <div className="mock-grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)' }}>
      <div className="card" style={{ padding: 26 }}>
        <span className="tag">Orçamento</span>
        <h3 style={{ fontSize: 30, marginTop: 14 }}>R$ 474,40</h3>
        <p className="small muted">Toque nos itens que você aprova</p>
        <div className="col" style={{ marginTop: 18 }}>
          {items.map(([d, v], i) => (
            <motion.div key={d} className="row between card-flat" style={{ padding: 14 }} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.1 }}>
              <span className="row small"><CheckCircle2 size={18} color="#65a30d" /> {d}</span><b className="small">R$ {v.toFixed(2).replace('.', ',')}</b>
            </motion.div>
          ))}
        </div>
        <span className="btn btn-dark" style={{ width: '100%', marginTop: 18 }}>Aprovar 3 itens</span>
      </div>
      <div className="card-dark hide-sm" style={{ display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <GlassWave style={{ inset: 0, opacity: 0.6 }} />
        <div style={{ position: 'relative' }}><ShieldCheck size={36} /><h3 style={{ fontSize: 22, marginTop: 12 }}>Aprovado pelo link</h3><p style={{ opacity: 0.7, fontSize: 13, marginTop: 6 }}>A oficina vê na hora, com data e hora.</p></div>
      </div>
    </div>
  )
}

function CrmMock() {
  return (
    <div className="mock-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
      {[['Clientes', '1.284', [3, 5, 4, 7, 6, 9, 11]], ['Autorizaram', '92%', [5, 6, 6, 7, 8, 8, 9]], ['NPS', '9,1', [7, 8, 8, 9, 9, 9, 9]], ['Orçamentos abertos', '6', [9, 7, 8, 5, 6, 4, 6]]].map(([l, v, d]) => (
        <div key={l} className="card"><div className="small muted">{l}</div><div className="kpi-value">{v}</div><Sparkline data={d} /></div>
      ))}
      <div className="card" style={{ gridColumn: '1 / -1' }}>
        {[['Juliana Ferreira', 'Biz 125', 'Orçamento enviado', 'amber'], ['Marcos Lima', 'CG 160 Titan', 'Autorizou', 'green'], ['Thiago Barbosa', 'CG 160 Fan', 'Pediu SAIR', 'red']].map(([n, m, s, c]) => (
          <div key={n} className="row between" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}><span className="row small"><span className="avatar sm">{n[0]}</span><b>{n}</b><span className="muted hide-sm">{m}</span></span><span className={'badge ' + c}>{s}</span></div>
        ))}
      </div>
    </div>
  )
}

function LinksMock() {
  return (
    <div className="mock-grid" style={{ gridTemplateColumns: '1fr auto 1fr', alignItems: 'center' }}>
      <div className="card" style={{ textAlign: 'center' }}><span className="avatar" style={{ margin: '0 auto' }}>A</span><b style={{ display: 'block', marginTop: 10 }}>Alagoas Motos</b><span className="small muted">Concessionária</span></div>
      <div className="col" style={{ alignItems: 'center' }}>
        <motion.div animate={{ x: [0, 8, 0] }} transition={{ repeat: Infinity, duration: 2 }}><Link2 size={22} /></motion.div>
        <span className="badge lime">OS 48212 encaminhada</span>
      </div>
      <div className="card" style={{ textAlign: 'center' }}><span className="avatar" style={{ margin: '0 auto', background: '#bfdbfe' }}>P</span><b style={{ display: 'block', marginTop: 10 }}>Protege Mais</b><span className="small muted">Proteção veicular</span></div>
    </div>
  )
}
