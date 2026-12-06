import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import api, { tokenStore } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(!!tokenStore.get())

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) { setUser(null); setLoading(false); return }
    try { setUser((await api.get('/auth/me')).data) } catch { setUser(null) } finally { setLoading(false) }
  }, [])

  useEffect(() => {
    refresh()
    const onLogout = () => setUser(null)
    window.addEventListener('lookia:logout', onLogout)
    return () => window.removeEventListener('lookia:logout', onLogout)
  }, [refresh])

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password })
    tokenStore.set(data.token); setUser(data.user); return data.user
  }
  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload)
    tokenStore.set(data.token); setUser(data.user); return data.user
  }
  // Local session is cleared first (no request leaves with a revoked token), then the token is revoked server-side.
  const logout = async () => {
    const token = tokenStore.get()
    tokenStore.set(null); setUser(null)
    if (token) {
      try { await api.post('/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } }) } catch { /* déjà déconnecté */ }
    }
  }

  const can = (...roles) => !!user && roles.includes(user.role)

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout, refresh, can }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
