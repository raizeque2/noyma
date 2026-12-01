# Noyma — design do MVP

## Por quê
Concessionárias e proteções veiculares recebem reclamação de "ninguém me dá retorno". O Noyma avisa o cliente sozinho, em cada etapa da moto, por WhatsApp e por um link de rastreio. É um SaaS vendido por empresa. O piloto é a Alagoas Motos (5 a 15 OS por dia).

## O que o MVP faz
- **Várias empresas** (concessionária ou proteção) no mesmo sistema, com login próprio e perfis dono/admin/consultor/mecânico.
- **Conexões entre empresas**: a OS pode ter uma empresa parceira, que vê a OS e recebe as atualizações. Por OS, define-se quem fala com o cliente: nós, o parceiro ou os dois.
- **Etapas personalizáveis** por empresa. Para cada etapa: visível ao cliente? envia sozinha ou passa por revisão? texto da mensagem.
- **Entrada da OS**: digitada ou lida do PDF do Microwork. Sem telefone lido, a OS não envia nada (nunca entra número de exemplo).
- **Atualização** por mecânico ou consultor, no celular: botão de etapa + foto + nota por ditado de voz (Web Speech API, grátis).
- **Link de rastreio por OS** (`/r/:token`): linha do tempo, previsão, fotos, mecânico e orçamento com valores, com aprovação item a item. O token tem 32 bytes aleatórios, é revogável e expira 7 dias depois de "Entregue". Mostra só o primeiro nome e a placa mascarada.
- **WhatsApp** por provedor trocável: `simulator` (navegador, modo demonstração), `baileys` (não oficial, servidor Node) e `meta_cloud` (API oficial, só configuração).
  - Na recepção sai uma mensagem pedindo autorização: "1 = SIM, 2 = SAIR". Nada mais é enviado sem SIM.
  - "SAIR" bloqueia o cliente para sempre (até ele pedir de novo).
  - Só envia em horário comercial (configurável). O que fica fora espera na fila.
  - Limite diário de mensagens por plano: Grátis 10, Pro 300, Rede 2000.
  - Aviso fixo no painel: use chip dedicado ou a API oficial.
  - NPS (0 a 10) pelo WhatsApp quando a OS vira "Entregue".
- **CRM próprio**: clientes, motos, histórico de OS e mensagens, orçamentos não aprovados. Integração: exportação CSV + webhook de eventos (para plugar Kommo/RD/Pós-Venda depois).
- **Landing page** com planos. A cobrança via Cakto fica para depois (o plano é só um campo hoje).

## Fora do MVP
Lembrete de revisão por km/tempo, oficinas externas, cobrança automática, IA paga.

## Abordagens consideradas
- **Backend**: Supabase (escolhido) × Firebase. O Firebase Spark não dá Storage nem Functions grátis em projeto novo; o Supabase grátis dá Postgres, Auth, Storage e RLS. As regras de acesso ficam em RLS e o link público usa RPC `security definer` que devolve só campos seguros, sem servidor próprio.
- **Modo demonstração**: a org Supabase está no limite de 2 projetos grátis. O app roda com um banco local no navegador (mesma forma das tabelas) até o projeto existir. Uma camada `db` (select/insert/update/rpc) tem duas implementações: local e Supabase.
- **WhatsApp**: Baileys (escolhido, sem navegador, ~150 MB de RAM, cabe em VM grátis) × whatsapp-web.js (precisa de Chromium, 1 GB+) × Evolution API (mais uma peça para hospedar).

## Visual
Referência "Runey": Poppins, fundo #f7f7f5, cards brancos com raio de 24px, barra lateral preta em pílula, botões escuros em pílula com sombra, onda de vidro verde-limão animada, selos de tendência verde/vermelho, KPIs com minigráfico. Animações com `motion` (entrada em cascata, layout compartilhado no kanban, transição de rotas).

## Decisões minhas (revisar)
- Planos: Grátis 10 msgs/dia, Pro 300, Rede 2000.
- Link expira 7 dias após "Entregue".
- Botões de resposta: reais só na API oficial; no Baileys vão como "responda 1 ou 2", porque os botões não oficiais deixaram de funcionar de forma confiável.
- Reescrita da nota sem IA paga: modelo de texto por etapa (grátis). Fica espaço para plugar IA depois.
