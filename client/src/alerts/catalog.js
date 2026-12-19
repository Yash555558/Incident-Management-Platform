import axios from 'axios'

export const api = axios.create({
  baseURL: '/api', withCredentials: true, timeout: 12000, headers: { 'X-OpsPulse': '1' },
})
export const levels = ['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL']
export const tones = {
  LOW: 'border border-blue-500/25 bg-blue-500/10 text-blue-300',
  MEDIUM: 'border border-amber-500/25 bg-amber-500/10 text-amber-300',
  HIGH: 'border border-orange-500/25 bg-orange-500/10 text-orange-300',
  CRITICAL: 'border border-red-500/25 bg-red-500/10 text-red-300',
}
export const severities = Object.keys(tones)
export const serviceLabel = s => s.name + ' / ' + s.environment
export const date = value => new Date(value).toLocaleString()
