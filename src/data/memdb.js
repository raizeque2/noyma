// Banco em memória com a mesma interface do adaptador Supabase (select/get/insert/update/remove).
// Usado no modo demonstração (persistido no IndexedDB) e nos testes.

export function createMemDb(tables = {}, onChange = () => {}) {
  const t = (name) => (tables[name] ||= [])
  const matches = (row, match) =>
    Object.entries(match).every(([k, v]) => (Array.isArray(v) ? v.includes(row[k]) : row[k] === v))
  const clone = (x) => (x == null ? x : structuredClone(x))

  return {
    tables,
    async select(table, match = {}, { order, asc = false, limit } = {}) {
      let rows = t(table).filter((r) => matches(r, match))
      if (order) rows = [...rows].sort((a, b) => ((a[order] ?? '') < (b[order] ?? '') ? -1 : 1) * (asc ? 1 : -1))
      return clone(limit ? rows.slice(0, limit) : rows)
    },
    async get(table, id) {
      return clone(t(table).find((r) => r.id === id) ?? null)
    },
    async insert(table, row) {
      const many = Array.isArray(row)
      const now = new Date().toISOString()
      const rows = (many ? row : [row]).map((r) => ({ id: globalThis.crypto.randomUUID(), created_at: now, ...clone(r) }))
      t(table).push(...rows)
      onChange(table)
      return clone(many ? rows : rows[0])
    },
    async update(table, id, patch) {
      const row = t(table).find((r) => r.id === id)
      if (!row) throw new Error(`${table} ${id} não encontrado`)
      Object.assign(row, clone(patch), { updated_at: new Date().toISOString() })
      onChange(table)
      return clone(row)
    },
    async remove(table, id) {
      const list = t(table)
      const i = list.findIndex((r) => r.id === id)
      if (i >= 0) list.splice(i, 1)
      onChange(table)
    }
  }
}
