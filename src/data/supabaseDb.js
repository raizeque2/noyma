// Adaptador Supabase com a mesma interface do memdb. Usado pelo navegador e pelo servidor do WhatsApp.
export function createSupabaseDb(sb, onWrite = () => {}) {
  const check = ({ data, error }) => { if (error) throw new Error(error.message); return data }
  return {
    async select(table, match = {}, { order, asc = false, limit } = {}) {
      let q = sb.from(table).select('*')
      for (const [k, v] of Object.entries(match)) q = Array.isArray(v) ? q.in(k, v) : v === null ? q.is(k, null) : q.eq(k, v)
      if (order) q = q.order(order, { ascending: asc })
      if (limit) q = q.limit(limit)
      return check(await q)
    },
    async get(table, id) { return check(await sb.from(table).select('*').eq('id', id).maybeSingle()) },
    async insert(table, row) {
      const data = check(await sb.from(table).insert(row).select())
      onWrite(table)
      return Array.isArray(row) ? data : data[0]
    },
    async update(table, id, patch) {
      const data = check(await sb.from(table).update(patch).eq('id', id).select().single())
      onWrite(table)
      return data
    },
    async remove(table, id) { check(await sb.from(table).delete().eq('id', id)); onWrite(table) }
  }
}
