# Servidor do WhatsApp

Lê a fila de mensagens no Supabase, envia pelo provedor de cada empresa e trata as respostas (SIM, SAIR, nota do NPS). Precisa ficar **ligado 24h**. O Cloud Functions e os planos que "dormem" não servem, porque a sessão do WhatsApp precisa ficar conectada.

## Onde rodar

| Opção | Custo | Observação |
|---|---|---|
| **Google Cloud e2-micro** (Always Free, regiões us-west1/us-central1/us-east1) | R$0 | 1 GB de RAM, sobra para o Baileys (~150 MB). Pede cartão para verificar a conta. |
| **Oracle Cloud Always Free** (ARM) | R$0 | Máquina maior. Cadastro chato; a Oracle pode recuperar VMs paradas. |
| PC da loja | R$0 | Cai junto com a energia e a internet da loja. Bom para o piloto. |
| VPS pequena (Hetzner, Contabo, Hostinger) | ~R$30–60/mês | Mais simples de manter. |

## Instalar

O servidor importa `../src/core`, então clone o repositório inteiro e rode tudo de dentro de `server/`.

```bash
git clone https://github.com/raizeque2/noyma.git && cd noyma/server
npm install
cp .env.example .env    # preencha SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e PUBLIC_URL
npm start
```

Para manter ligado e voltar sozinho depois de reiniciar:

```bash
npm i -g pm2
pm2 start npm --name noyma-wa -- start
pm2 save && pm2 startup
```

## Conectar o chip

1. No app: **Configurações → WhatsApp → Chip por QR code → Salvar**.
2. Em até 1 minuto o QR code aparece na mesma tela.
3. No celular do chip: **WhatsApp → Aparelhos conectados → Conectar aparelho**.

A sessão fica em `server/.sessions/` (está no `.gitignore`). **Nunca envie essa pasta para o git nem para ninguém**: ela dá acesso ao WhatsApp do chip.

## Proteções contra banimento

Já estão no código:

- Só envia para quem respondeu **SIM**.
- **SAIR** bloqueia na hora.
- Só envia em **horário comercial**.
- **Limite diário** por plano.
- **Intervalo aleatório** de 8 a 20 s entre mensagens, com "digitando…" antes de cada envio.
- Confere se o número tem WhatsApp antes de mandar.

O que cabe a você:

- Use um **chip dedicado** e aqueça o número nos primeiros dias, com poucos envios e conversas reais.
- Não importe listas antigas para disparo.

Mesmo assim, **o modo por QR code vai contra os termos do WhatsApp**, e o número pode ser banido sem aviso.

## API oficial da Meta (sem risco de banimento)

Preencha no `.env`: `META_TOKEN`, `META_PHONE_ID`, `META_ORG_ID`, `META_APP_SECRET` e `META_VERIFY_TOKEN`. No app, escolha **API oficial (Meta)**.

- O webhook fica em `https://SEU-SERVIDOR/meta/webhook`. Ele precisa de HTTPS: use um proxy como Caddy ou o Cloudflare Tunnel.
- A 1ª mensagem (pedido de autorização) precisa ser um **modelo aprovado** pela Meta. Coloque o nome dele em `META_OPTIN_TEMPLATE`.
- Na API oficial, as respostas viram **botões de verdade** ("Sim, quero" / "Sair").
- Custo: a Meta cobra por mensagem de modelo. Para "utilidade" no Brasil, a referência é alguns centavos de real por mensagem. Confira a tabela atual da Meta antes de decidir.
