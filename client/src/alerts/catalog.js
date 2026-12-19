import axios from 'axios'

export const api = axios.create({
  baseURL: '/api', withCredentials: true, timeout: 12000, headers: { 'X-OpsPulse': '1' },
})
export const levels = ['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL']
export const tones = {
  LOW: 'bg-sky-400/10 text-sky-300',
  MEDIUM: 'bg-yellow-400/10 text-yellow-300',
  HIGH: 'bg-orange-400/10 text-orange-300',
  CRITICAL: 'bg-rose-400/10 text-rose-300',
}
export const severities = Object.keys(tones)
export const serviceLabel = s => s.name + ' / ' + s.environment
export const date = value => new Date(value).toLocaleString()
