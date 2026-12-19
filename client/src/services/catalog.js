import axios from 'axios'
import { Blocks, Database, Globe, KeyRound, Network, Server, Waypoints } from 'lucide-react'

export const icons = {
  'Backend API': Server, 'Frontend Application': Globe, Database, Authentication: KeyRound,
  Infrastructure: Network, Microservice: Blocks, Other: Waypoints,
}
export const categories = Object.keys(icons)
export const environments = ['Production', 'Staging', 'Development']
export const tones = {
  Operational: 'border border-emerald-500/25 bg-emerald-500/10 text-emerald-300',
  Degraded: 'border border-amber-500/25 bg-amber-500/10 text-amber-300',
  Down: 'border border-red-500/25 bg-red-500/10 text-red-300',
  Maintenance: 'border border-blue-500/25 bg-blue-500/10 text-blue-300',
  Unknown: 'border border-zinc-700 bg-zinc-800/60 text-zinc-300',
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
