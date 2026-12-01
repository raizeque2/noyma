// Provedor NÃO OFICIAL (Baileys): conecta um chip lendo QR code, como o WhatsApp Web.
// Risco: o WhatsApp pode banir o número. Use chip dedicado e poucos envios.
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } from 'baileys'
import QRCode from 'qrcode'
import pino from 'pino'
import { rm } from 'node:fs/promises'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const rand = (a, b) => a + Math.random() * (b - a)

/**
 * Uma conexão por empresa. `onStatus({status, qr, phone})` grava no banco; `onText(phone, text)` trata respostas.
 */
export function createBaileysConnection({ orgId, dir, onStatus, onText, log }) {
  let sock = null
  let stopped = false
  let lastSent = 0

  async function start() {
    const { state, saveCreds } = await useMultiFileAuthState(`${dir}/${orgId}`)
    const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }))
    sock = makeWASocket({ auth: state, version, browser: Browsers.ubuntu('Noyma'), logger: pino({ level: 'warn' }), markOnlineOnConnect: false, syncFullHistory: false })
    sock.ev.on('creds.update', saveCreds)

    sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
      if (qr) await onStatus({ status: 'qr', qr: await QRCode.toDataURL(qr, { margin: 1, width: 320 }), phone: null })
      if (connection === 'open') await onStatus({ status: 'open', qr: null, phone: sock.user?.id?.split(':')[0]?.split('@')[0] || null })
      if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode
        if (code === DisconnectReason.loggedOut) {
          log.warn({ orgId }, 'sessão encerrada no celular; apagando credenciais')
          await rm(`${dir}/${orgId}`, { recursive: true, force: true })
          await onStatus({ status: 'logged_out', qr: null, phone: null })
        } else {
          await onStatus({ status: 'reconnecting', qr: null, phone: null })
        }
        if (!stopped) setTimeout(start, 5000)
      }
    })

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return
      for (const m of messages) {
        if (m.key.fromMe || !m.message) continue
        // shortcut: com endereçamento LID o número real vem em remoteJidAlt/senderPn; sem ele, ignoramos (grupo/desconhecido).
        const jid = [m.key.remoteJid, m.key.remoteJidAlt, m.key.senderPn].find((j) => j?.endsWith('@s.whatsapp.net'))
        if (!jid) continue
        const text = m.message.conversation || m.message.extendedTextMessage?.text ||
          m.message.buttonsResponseMessage?.selectedButtonId || m.message.listResponseMessage?.singleSelectReply?.selectedRowId || ''
        if (text) await onText(jid.split('@')[0], text).catch((e) => log.error(e, 'falha ao tratar resposta'))
      }
    })
  }

  return {
    start,
    stop() { stopped = true; sock?.end?.() },
    /** Envia com ritmo humano: intervalo aleatório entre mensagens e "digitando…". */
    async send({ to, body }) {
      if (!sock?.user) throw new Error('WhatsApp desconectado')
      const jid = `${to}@s.whatsapp.net`
      const [found] = await sock.onWhatsApp(jid)
      if (!found?.exists) throw new Error('Número sem WhatsApp')
      const wait = lastSent + rand(8000, 20000) - Date.now()
      if (wait > 0) await sleep(wait)
      await sock.presenceSubscribe(found.jid).catch(() => {})
      await sock.sendPresenceUpdate('composing', found.jid).catch(() => {})
      await sleep(rand(1500, 4000))
      await sock.sendPresenceUpdate('paused', found.jid).catch(() => {})
      const r = await sock.sendMessage(found.jid, { text: body })
      lastSent = Date.now()
      return { id: r?.key?.id }
    }
  }
}
