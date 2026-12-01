# Noyma

Rastreio de OS e WhatsApp automático para concessionárias de motos e proteções veiculares. Cada etapa da moto vira uma mensagem no WhatsApp e um link de rastreio, e o cliente aprova o orçamento pelo celular.

## Rodar agora (modo demonstração)

Sem nenhuma configuração, o app roda com um banco local no navegador e dados fictícios.

```bash
npm install
npm run dev
```

Abra o endereço que aparecer e clique em **Ver demonstração**.

- Dono: `demo@noyma.app` / `demo1234`
- Mecânico: `joao@demo.app` / `demo1234`

Na demonstração o WhatsApp é simulado. Em **Mensagens** há um celular onde você responde como o cliente: SIM, SAIR, VOLTAR ou uma nota de 0 a 10.

## Ligar o banco de verdade (Supabase, plano grátis)

1. Crie um projeto no Supabase. Hoje a sua organização já está no limite de 2 projetos grátis: pause um, crie outra organização ou passe para o Pro.
2. Em **SQL Editor**, rode `supabase/migrations/0001_init.sql`.
3. Copie `.env.example` para `.env` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (Settings → API).
4. Em **Authentication → URL Configuration**, coloque o endereço do app.
5. Publique o front grátis na Vercel, na Netlify ou no Cloudflare Pages (`npm run build`, pasta `dist`). Configure o site para sempre devolver o `index.html` (SPA).
6. Para o WhatsApp de verdade, siga [server/README.md](server/README.md).

## O que tem

- **Landing page** com planos e perguntas frequentes.
- **Login e conta por empresa**, com perfis dono, admin, consultor e mecânico.
- **Quadro de OS** por etapa, arrastando os cards. A OS pode ser digitada ou lida do **PDF do Microwork**, com o QR de rastreio carimbado para imprimir.
- **Tela do mecânico** no celular: um toque na etapa, foto pela câmera e nota ditada por voz (grátis, pelo navegador).
- **Mensagens por etapa**: cada etapa define se o cliente vê, se a mensagem sai sozinha ou passa por revisão, e o texto.
- **Proteções do WhatsApp**:
  - pedido de autorização (SIM);
  - SAIR respeitado na hora;
  - horário comercial;
  - limite diário por plano (Grátis 10, Pro 300, Rede 2000);
  - aviso de chip dedicado ou API oficial.
- **Link de rastreio** (`/r/:token`):
  - token de 192 bits, revogável, expira 7 dias depois da entrega;
  - mostra só o primeiro nome e a placa mascarada;
  - linha do tempo, fotos e previsão;
  - **aprovação do orçamento item a item**.
- **NPS** pelo WhatsApp quando a OS é entregue.
- **CRM**: clientes, motos, histórico, conversa, anotações, orçamentos pendentes e exportação CSV.
- **Conexões entre empresas** por código: encaminhar a OS e escolher quem fala com o cliente.
- **Integração**: CSV e webhook de eventos (com o Supabase).

## Testes

```bash
npm test          # motor de mensagens (SIM, SAIR, limite, horário, NPS) e leitor do PDF
npm run test:sql  # migração + regras de acesso (RLS) num Postgres em memória
```

## Estrutura

```
src/core/      regras puras (etapas, token, motor de mensagens). Usadas pelo app e pelo servidor
src/data/      banco local/Supabase, operações, dados fictícios, leitor de PDF
src/pages/     landing, login, rastreio público e o app
server/        servidor do WhatsApp (Baileys ou API oficial da Meta)
supabase/      migração SQL com RLS e funções do link público
docs/design.md decisões do MVP
```

## Segurança

- Segredos (service role, token da Meta, sessão do WhatsApp) ficam **só no servidor**, nunca no navegador nem no git.
- Todas as tabelas têm RLS. O link público usa funções que devolvem só os campos seguros.

## Fica para a próxima fase

- Cobrança pela Cakto.
- Lembrete de revisão.
- Oficinas externas.
- Reescrita da nota com IA.
- Limite de acessos por IP no link.
