# Prompt — Projeto Oficina (separado do Pós-Venda)

Você vai começar um projeto NOVO e separado: o sistema de acompanhamento de oficina de uma concessionária de motos Honda. Ele nasce de um módulo que hoje está dentro do sistema Pós-Venda e vai virar produto próprio.

## O que eu quero (visão do dono)
1. **WhatsApp conectado a um número nosso, sem a API oficial da Meta** (sem Cloud API / sem BSP). O sistema manda as atualizações da moto para o cliente e, se der, recebe respostas.
2. **Link único de rastreamento por cliente/moto**: o cliente abre e vê em que etapa a moto está (tipo rastreio de entrega), sem login.
3. **CRM**: ou um CRM próprio simples, ou integrar com algum CRM compatível. Essa escolha a gente decide depois; deixe a estrutura pronta para os dois caminhos.

## ANTES DE ESCREVER QUALQUER CÓDIGO: pergunte
Faça o **máximo de perguntas possível** para entender o que eu quero. Pergunte em rodadas, agrupadas por tema, com opções sugeridas e a sua recomendação quando fizer sentido (eu respondo rápido se tiver alternativa marcada). Só comece a programar depois que eu responder e você me devolver um resumo do que entendeu + plano do MVP, e eu aprovar.

Pontos que você PRECISA cobrir (e acrescente os que faltarem):

**Fluxo da oficina**
- Quantas lojas/oficinas, quantas OS por dia, quantos mecânicos e consultores.
- Quem atualiza a etapa (mecânico no celular, consultor, chefe de oficina) e como (botão, foto, áudio).
- Quais etapas existem hoje (recepção, diagnóstico, aguardando aprovação, aguardando peça, em serviço, lavagem, pronta, entregue…) e quais o cliente pode ver.
- De onde vem a OS hoje (sistema Microwork? PDF? digitado?) e se dá para importar automático.
- Oficinas externas / parceiras / proteção veicular entram também?

**Link de rastreamento**
- Um link por OS ou um link por moto (com histórico de todas as passagens)?
- O que o cliente vê: etapa, previsão de entrega, fotos, vídeo, nome do mecânico, orçamento com valores? Pode **aprovar orçamento pelo link**?
- Quanto tempo o link fica ativo depois da entrega. Domínio próprio? Visual/marca.
- Avaliação (NPS) no final pelo próprio link?

**WhatsApp sem a Meta**
- Número dedicado (chip só para isso) ou o número atual da loja? Um por loja ou um central?
- Só enviar avisos, ou também receber e responder (caixa de entrada para a equipe)? Quem atende?
- Mensagens saem sozinhas ou passam por aprovação de alguém antes?
- Horário permitido de envio, limite por dia, o que fazer quando o cliente pede para parar.
- Onde vai rodar o servidor do WhatsApp (precisa ficar ligado 24h): VPS paga, PC na loja, outro? Quanto posso gastar por mês?

**CRM**
- O que espero do CRM: histórico do cliente e da moto, lembrete de revisão por km/tempo, funil de orçamento não aprovado, pós-venda/NPS, campanhas?
- Já usamos ou pensamos em algum CRM (Kommo, RD Station CRM, Pipedrive, HubSpot, Chatwoot para atendimento…)? Ou começa próprio?
- De onde importar a base de clientes.

**Tecnologia e acesso**
- Firebase de novo (projeto novo) ou outra stack? Nome do repositório no GitHub.
- Login ligado ao Pós-Venda (mesmas contas) ou independente? Perfis: admin, consultor, mecânico.
- Mecânico usa celular próprio? Precisa funcionar como app (PWA)?
- Quer IA (reescrever a nota do mecânico em linguagem de cliente, ler a OS por foto/PDF)?

## Riscos que você deve me explicar com clareza (antes de eu decidir)
- WhatsApp sem a API oficial usa bibliotecas não oficiais (Baileys, WPPConnect, Evolution API, whatsapp-web.js). **Isso vai contra os termos do WhatsApp e o número pode ser banido**, principalmente com envio em massa ou para quem não salvou o contato. Explique o risco, como reduzir (chip dedicado, aprovação manual, poucos envios, só para quem deixou a moto, opt-out) e quanto custaria migrar para a API oficial depois.
- Esse servidor precisa ficar sempre ligado (Cloud Functions não serve para manter a sessão). Mostre as opções e custos.
- LGPD: consentimento do cliente para receber mensagens e o que o link mostra publicamente.

## Ponto de partida (código que já existe — leia, NÃO altere o repositório do Pós-Venda)
Repositório do Pós-Venda: `C:\Users\ALAGOAS MOTOS 2\Downloads\posvenda-git` (React 18 + Vite + Firebase). Módulo atual da oficina, para reaproveitar ideias e código:
- `src/oficina-tracker/schema.js` — etapas (`STAGES`), `generateTrackingToken`, `firstNameOnly`, `maskPlate`, SLA, validações, modos de aprovação (`manual_approval` / `auto_sent`).
- `src/oficina-tracker/repository.js` — dados (hoje local/simulado).
- `src/oficina-tracker/services/whatsapp.js` — envio só SIMULADO (devolve link `wa.me`) e fila de mensagens com aprovação.
- `src/oficina-tracker/services/pdfOs.js` — lê a OS do PDF do Microwork e carimba o QR code do rastreio no PDF.
- `src/oficina-tracker/services/ai.js` — extração da OS por imagem e reescrita da mensagem.
- Telas: `src/pages/AcompanhamentoOficina.jsx` (painel/kanban), `OficinaMobileOS.jsx` (celular do mecânico), `AdminOficina.jsx`, `CatalogoOficina.jsx` (fotos oficiais em `public/motos/*.webp`).

## Como construir (depois das respostas)
- Camada de WhatsApp desacoplada (um "provedor" trocável): simulador local, provedor não oficial escolhido, e espaço para a API oficial da Meta no futuro, só trocando configuração.
- Link de rastreio: token longo e impossível de adivinhar, revogável, com validade; mostra só primeiro nome e placa mascarada; limite de acessos; sem dados de outros clientes.
- CRM: modelo próprio de clientes / motos / OS / interações e uma camada de integração (exportar/sincronizar) para plugar um CRM externo depois.
- MVP primeiro: cadastro/importação da OS → atualização de etapa pelo mecânico → link do cliente → mensagem no WhatsApp com aprovação. O resto em fases.

## Regras
- Nunca exponha, imprima ou faça commit de senhas, tokens, chaves, sessão do WhatsApp ou valores de `.env`. Segredos ficam no servidor/Secret Manager, nunca no frontend.
- Sem deploy, sem dados reais, sem comandos destrutivos. Testes e prints com dados fictícios.
- Não conceda privilégios por padrão; não desative autenticação/validação para testes passarem.
- Se faltar credencial ou configuração externa, monte a estrutura segura e documente exatamente o que falta, sem inventar.
- Respostas e comentários em português, curtos, explicando o porquê.

Comece pela primeira rodada de perguntas.
