import axios from 'axios'
import { useCallback, useEffect, useRef, useState } from 'react'

export function useHealth() {
  const [health, setHealth] = useState({ checking: true })
  const current = useRef(null)
  const refresh = useCallback(async () => {
    current.current?.abort()
    const controller = new AbortController()
    current.current = controller
    setHealth(previous => ({ ...previous, checking: true }))
    let api = false
    let db = false
    try {
      const { data, status } = await axios.get('/api/health', {
        signal: controller.signal, timeout: 5000,
        validateStatus: code => code === 200 || code === 503,
      })
      db = status === 200 && data.database === 'connected'
      api = db || (status === 503 && data.database === 'disconnected')
    } catch {
      // A failed request cannot establish the database state.
    }
    if (!controller.signal.aborted) setHealth({ api, db, time: new Date() })
  }, [])
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 30000)
    return () => {
      clearInterval(timer)
      current.current?.abort()
    }
  }, [refresh])
  return [health, refresh]
}
