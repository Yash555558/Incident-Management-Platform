import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import axios from 'axios'
import App from './App'
import AuthPage from './AuthPage'
import { Auth } from './useAuth'
import { Toaster } from '@/components/ui/sonner'

const api = axios.create({
  baseURL: '/api/auth', withCredentials: true, timeout: 12000,
  headers: { 'X-OpsPulse': '1' },
})

export default function AuthProvider() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    api.get('/me', { signal: controller.signal })
      .then(({ data }) => setUser(data.user))
      .catch(error => {
        if (!controller.signal.aborted && error.response?.status !== 401)
          setNotice('Unable to check your session. Check the API and reload.')
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 5000)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!user) return
    const controller = new AbortController()
    async function recheck() {
      if (document.hidden) return
      try {
        const { data } = await api.get('/me', { signal: controller.signal })
        if (data.user.id !== user.id) window.location.reload()
      } catch (error) {
        if (error.response?.status === 401 && !controller.signal.aborted) {
          setUser(null)
          setNotice('Session expired. Please sign in again.')
        }
      }
    }
    const timer = setInterval(recheck, 60000)
    window.addEventListener('focus', recheck)
    return () => {
      controller.abort()
      clearInterval(timer)
      window.removeEventListener('focus', recheck)
    }
  }, [user])

  async function authenticate(action, fields) {
    setBusy(true)
    try {
      const { data } = await api.post('/' + action, fields)
      setUser(data.user)
      setNotice(action === 'login' ? 'Signed in successfully.' : 'Your account is ready.')
    } catch (error) {
      throw new Error(error.response?.data?.error || 'Cannot reach OpsPulse. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function launchDemo() {
    setBusy(true)
    try {
      const { data } = await api.post('/demo', {})
      setUser(data.user)
      setNotice('Interactive demo workspace ready.')
    } catch (error) {
      throw new Error(error.response?.data?.error || 'Unable to launch demo workspace. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function resetDemo() {
    setBusy(true)
    try {
      await api.post('/demo/reset', {})
      setNotice('Demo workspace reset to initial template.')
      window.location.reload()
    } catch (error) {
      setNotice(error.response?.data?.error || 'Unable to reset demo workspace.')
    } finally {
      setBusy(false)
    }
  }

  async function logout() {
    setBusy(true)
    try {
      await api.post('/logout', {})
    } catch (error) {
      if (error.response?.status !== 401) {
        setNotice('Sign out failed. Please try again.')
        return
      }
    } finally {
      setBusy(false)
    }
    setUser(null)
    setNotice('Signed out.')
  }

  if (loading) {
    return (
      <p role="status" className="grid min-h-dvh place-items-center bg-background text-sm text-muted-foreground">
        Checking session...
      </p>
    )
  }

  return (
    <Auth.Provider value={{ user, authenticate, launchDemo, resetDemo, logout, busy }}>
      <Routes>
        {['login', 'register'].map(action => (
          <Route
            key={action}
            path={'/' + action}
            element={user ? <Navigate replace to="/" /> : <AuthPage key={action} action={action} />}
          />
        ))}
        <Route path="*" element={user ? <App /> : <Navigate replace to="/login" />} />
      </Routes>
      {notice && (
        <div
          role="status"
          className="fixed right-4 bottom-4 left-4 z-50 rounded-md border border-border bg-card px-4 py-3 text-xs text-foreground shadow-xl sm:left-auto sm:max-w-sm"
        >
          {notice}
        </div>
      )}
      <Toaster />
    </Auth.Provider>
  )
}
