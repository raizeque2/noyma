import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { currentUser, memberships, signOut } from './data/api.js'
import { effectivePlan } from './core/schema.js'

const Ctx = createContext(null)
export const useSession = () => useContext(Ctx)
const ORG_KEY = 'noyma.org'

export function SessionProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, mems: [], orgId: null })

  const refresh = useCallback(async () => {
    const user = await currentUser()
    const mems = user ? await memberships(user.id) : []
    const saved = localStorage.getItem(ORG_KEY)
    const orgId = mems.find((m) => m.org_id === saved)?.org_id || mems[0]?.org_id || null
    setState({ loading: false, user, mems, orgId })
  }, [])

  useEffect(() => {
    refresh()
    const onChange = (e) => { if (['orgs', 'members'].includes(e.detail) || e.detail?.remote) refresh() }
    window.addEventListener('db:change', onChange)
    return () => window.removeEventListener('db:change', onChange)
  }, [refresh])

  const current = state.mems.find((m) => m.org_id === state.orgId)
  const value = {
    ...state,
    org: current?.org || null,
    plan: effectivePlan(current?.org),
    role: current?.role || null,
    member: current || null,
    canManage: ['owner', 'admin'].includes(current?.role),
    setOrgId: (id) => { localStorage.setItem(ORG_KEY, id); setState((s) => ({ ...s, orgId: id })) },
    refresh,
    logout: async () => { await signOut(); await refresh() }
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
