import axios from 'axios'
import { Blocks, Database, Globe, KeyRound, Network, Server, Waypoints } from 'lucide-react'

export const icons = {
  'Backend API': Server, 'Frontend Application': Globe, Database, Authentication: KeyRound,
  Infrastructure: Network, Microservice: Blocks, Other: Waypoints,
}
export const categories = Object.keys(icons)
export const environments = ['Production', 'Staging', 'Development']
export const tones = {
  Operational: 'text-emerald-300 bg-emerald-400/10',
  Degraded: 'text-amber-300 bg-amber-400/10',
  Down: 'text-rose-300 bg-rose-400/10',
  Maintenance: 'text-sky-300 bg-sky-400/10',
  Unknown: 'text-slate-300 bg-slate-400/10',
}
export const statuses = Object.keys(tones)
export const api = axios.create({
  baseURL: '/api/services', withCredentials: true, timeout: 12000,
  headers: { 'X-OpsPulse': '1' },
})
export function message(error) {
  const body = error.response?.data
  if (body?.fields?.length && body.fields[0]) return 'Check the ' + body.fields.join(', ') + ' field.'
  return body?.error || 'Could not reach the service registry. Please try again.'
}
