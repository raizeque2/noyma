// Lê a OS do PDF do Microwork. Campo não encontrado fica vazio: nunca inventa telefone ou nome.
import QRCode from 'qrcode'

export function parseMicroworkText(text = '', fileName = '') {
  const clean = String(text || '').replace(/\s+/g, ' ')
  const pick = (re) => clean.match(re)?.[1]?.trim() || ''
  const phone = clean.match(/(?:\+?55\s*)?\(?([1-9]{2})\)?\s*(9\d{4})[-.\s]?(\d{4})/)
  return {
    number: pick(/(?:O\.?\s*S\.?|ORDEM DE SERVI[CÇ]O)\s*[:#Nº°.\s-]*([0-9]{4,8})/i) || (fileName.match(/([0-9]{4,8})/)?.[1] ?? ''),
    customer_name: pick(/(?:CLIENTE|PROPRIET[AÁ]RIO)\s*[:-]\s*([A-ZÀ-Ú][A-Za-zÀ-ú\s]{3,45}?)(?=\s+(?:CPF|CNPJ|FONE|TEL|CEL|ENDERE|PLACA|VE[IÍ]CULO|MODELO|$))/i),
    customer_phone: phone ? phone[1] + phone[2] + phone[3] : '',
    vehicle_model: pick(/(?:MODELO|VE[IÍ]CULO|MOTO)\s*[:-]\s*([A-Z0-9À-Ú][A-Za-z0-9À-ú\s./-]{3,32}?)(?=\s+(?:PLACA|CHASSI|ANO|COR|KM|$))/i),
    vehicle_plate: (clean.match(/\b([A-Z]{3}[- ]?[0-9][A-Z0-9][0-9]{2})\b/i)?.[1] || '').toUpperCase().replace(/[^A-Z0-9]/g, ''),
    consultant: pick(/(?:CONSULTOR|ATENDENTE|RECEPCIONISTA)\s*[:-]\s*([A-ZÀ-Ú][A-Za-zÀ-ú\s]{2,28}?)(?=\s+(?:DATA|HORA|PREVIS|LOJA|$))/i)
  }
}

export async function readMicroworkPdf(file) {
  const buf = await file.arrayBuffer()
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
  const doc = await pdfjs.getDocument({ data: buf.slice(0) }).promise
  const pages = []
  for (let i = 1; i <= Math.min(doc.numPages, 2); i++) {
    const c = await (await doc.getPage(i)).getTextContent()
    pages.push(c.items.map((it) => it.str).join(' '))
  }
  const text = pages.join(' ')
  if (text.replace(/\s/g, '').length < 20) throw new Error('Este PDF parece ser uma imagem escaneada. Preencha os campos à mão.')
  return { fields: parseMicroworkText(text, file.name), bytes: buf }
}

/** Carimba o QR (link do cliente) no canto superior direito da 1ª página e abre para imprimir. */
export async function stampQr(pdfBytes, url, label) {
  const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib')
  const pdf = await PDFDocument.load(pdfBytes, { ignoreEncryption: true })
  const page = pdf.getPage(0)
  const { width, height } = page.getSize()
  const png = await pdf.embedPng(await QRCode.toDataURL(url, { width: 240, margin: 1 }))
  const font = await pdf.embedFont(StandardFonts.HelveticaBold)
  const w = 112, h = 128, x = width - w - 18, y = height - h - 18
  page.drawRectangle({ x, y, width: w, height: h, color: rgb(1, 1, 1), borderColor: rgb(0.1, 0.1, 0.1), borderWidth: 1 })
  page.drawImage(png, { x: x + 14, y: y + 36, width: 84, height: 84 })
  page.drawText('Acompanhe sua moto', { x: x + 8, y: y + 21, size: 7.5, font })
  page.drawText(label, { x: x + 8, y: y + 9, size: 7, font })
  const out = await pdf.save()
  window.open(URL.createObjectURL(new Blob([out], { type: 'application/pdf' })), '_blank', 'noopener')
}
