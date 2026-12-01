# Noyma: plano da fase 2

## Modelo de cobrança (decidido)
Mensalidade fixa. Nada de cobrar por resultado. O software continua sendo a porta de entrada, e o valor está em resolver o "ninguém me dá retorno".

| Plano | Preço | Mensagens/dia | Usuários |
|---|---|---|---|
| Grátis | R$0 | 10 | 3 |
| Pro | R$149/mês | 300 | 15 |
| Rede | R$449/mês | 2.000 | 100 |

**Teste de 7 dias do Pro, sem cartão.** Toda empresa nova começa no teste. Quando ele acaba sem assinatura, a empresa cai para o Grátis: não perde dados, só volta ao limite de 10 mensagens por dia.

## Etapa 1: cobrança e teste (esta entrega)
- Teste de 7 dias com aviso no app (dias restantes + botão Assinar).
- Produto **Noyma** na Cakto com duas ofertas de assinatura mensal (Pro e Rede).
- Botão Assinar abre o checkout da Cakto com `?callback=<id da empresa>`.
- Webhook da Cakto → Edge Function do Supabase. A função confere a assinatura HMAC, ignora eventos repetidos e:
  - libera o plano em compra aprovada, assinatura criada, renovada ou recuperada;
  - marca a assinatura como atrasada (mantém o plano) quando a cobrança atrasa ou a renovação é recusada;
  - volta para o Grátis em cancelamento, reembolso ou chargeback.
- O plano e o teste só mudam pelo servidor. Nem o dono da empresa consegue se dar plano pelo app.

## Etapa 2: agentes que tiram trabalho do balcão
1. **"Ficou pronta?" automático.** O cliente pergunta no WhatsApp e o agente responde com a etapa real da OS e o link. Se não entender, passa para a equipe.
2. **Cobrança de orçamento parado.** Orçamento enviado e sem resposta em 24h ganha um lembrete gentil. Depois de 48h, alerta para o consultor ligar.
3. **Salvar o detrator.** Nota de 0 a 6 no NPS abre um alerta na hora para o gerente, com o histórico da OS, antes de virar reclamação.
4. **Nota do mecânico em linguagem de cliente**, usando a IA mais barata disponível. O modelo de texto atual continua como alternativa sem custo.

## Etapa 3: provar o valor para renovar
- **Relatório mensal por empresa:**
  - NPS;
  - % de clientes avisados em cada etapa;
  - tempo médio sem atualização;
  - orçamentos aprovados pelo link;
  - ligações de "ficou pronta?" evitadas (estimativa).
- O relatório é enviado ao dono por e-mail ou WhatsApp todo dia 1º. É o argumento para renovar e para subir de plano.

## Riscos
- O WhatsApp não oficial pode ser banido: manter o aviso de chip dedicado e oferecer a API oficial no Rede.
- O teste sem cartão converte menos que o teste com cartão. Se a conversão ficar baixa, passamos a ligar `trial_days` na oferta da Cakto, que já suporta isso.
