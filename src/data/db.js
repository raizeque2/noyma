// Escolhe o banco: Supabase (se configurado) ou local no navegador (modo demonstração).
import { createClient } from '@supabase/supabase-js'
import { createMemDb } from './memdb.js'
import { createSupabaseDb } from './supabaseDb.js'

const URL_ = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
export const isDemo = !(URL_ && KEY)
export const supabase = isDemo ? null : createClient(URL_, KEY)

const emit = (table) => window.dispatchEvent(new CustomEvent('db:change', { detail: table }))

// ---------- Local (IndexedDB) ----------
const IDB = 'noyma', STORE = 'kv', DBKEY = 'db.v1'
function idb(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(IDB, 1)
    open.onupgradeneeded = () => open.result.createObjectStore(STORE)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, mode)
      const req = fn(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(req?.result)
      tx.onerror = () => reject(tx.error)
    }
  })
}

let saveTimer
async function createLocalDb() {
  const tables = (await idb('readonly', (s) => s.get(DBKEY))) || {}
  const db = createMemDb(tables, (table) => {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => idb('readwrite', (s) => s.put(tables, DBKEY)).catch(console.error), 150)
    emit(table)
  })
  db.reset = async () => { await idb('readwrite', (s) => s.delete(DBKEY)); for (const k of Object.keys(tables)) delete tables[k] }
  return db
}

export const dbReady = isDemo ? createLocalDb() : Promise.resolve(createSupabaseDb(supabase, emit))

// Mudanças feitas por outros (servidor do WhatsApp, colegas, cliente no link) atualizam a tela.
if (!isDemo) supabase.channel('noyma').on('postgres_changes', { event: '*', schema: 'public' }, (p) => emit(p.table)).subscribe()
export let db = null
dbReady.then((d) => { db = d })

// Outra aba do mesmo navegador (ex.: link do cliente) mudou o banco local → recarrega.
if (isDemo && 'BroadcastChannel' in window) {
  const bc = new BroadcastChannel('noyma-db')
  window.addEventListener('db:change', (e) => { if (!e.detail?.remote) bc.postMessage('x') })
  bc.onmessage = async () => {
    const fresh = (await idb('readonly', (s) => s.get(DBKEY))) || {}
    Object.assign(db.tables, fresh)
    window.dispatchEvent(new CustomEvent('db:change', { detail: { remote: true } }))
  }
}

/** Comprime a foto (máx. 1280px, JPEG) e devolve a URL pública. */
export async function uploadPhoto(file, orgId) {
  const blob = await compressImage(file)
  if (isDemo) return await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob) })
  // shortcut: bucket público com caminho UUID (impossível de adivinhar); trocar por URL assinada se exigirem sigilo forte.
  const path = `${orgId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw new Error(error.message)
  return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl
}

async function compressImage(file, max = 1280) {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale)
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
  return await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.78))
}
