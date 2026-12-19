// @vitest-environment jsdom
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { api } from '../alerts/catalog'
import Dashboard, { formatDurationMetric } from './Dashboard'

vi.mock('axios', () => ({ default: { create: () => ({ get: vi.fn() }) } }))

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

const overviewPayload = {
  window: { range: '7d', from: '2026-12-13T00:00:00Z', to: '2026-12-20T00:00:00Z', granularity: 'day' },
  current: {
    totalServices: 4, operationalServices: 2, degradedServices: 1, downServices: 1,
    maintenanceServices: 0, unknownServices: 0, activeIncidents: 2, criticalIncidents: 1,
    resolvedIncidents: 5, activeAlerts: 2, criticalAlerts: 1,
  },
  range: { incidentsCreated: 3, incidentsResolved: 2, alertsTriggered: 4, totalLogs: 120, errorLogs: 18 },
  performance: { mttaMs: 252000, mttaSampleCount: 3, mttrMs: 1428000, mttrSampleCount: 2 },
}

function mockAll(ov = overviewPayload) {
  api.get.mockImplementation(async url => {
    if (url.startsWith('/dashboard/overview')) return { data: ov }
    if (url.startsWith('/dashboard/incident-trends')) return {
      data: {
        trends: [{ bucket: '2026-12-19', label: 'Dec 19', created: 2, resolved: 1 }],
        bySeverity: [], byStatus: [],
        bySource: [{ source: 'AUTOMATIC', count: 2 }, { source: 'MANUAL', count: 1 }],
        byService: [],
      },
    }
    if (url.startsWith('/dashboard/service-health')) return {
      data: {
        services: [{
          _id: 'svc1', name: 'Payment API', environment: 'Production',
          status: 'Degraded', statusSource: 'manual', activeIncidents: 1, activeAlerts: 1,
          lastActivityAt: '2026-12-19T18:00:00Z',
        }],
      },
    }
    if (url.startsWith('/dashboard/alert-distribution')) return {
      data: {
        bySeverity: [
          { severity: 'LOW', count: 0 }, { severity: 'MEDIUM', count: 1 },
          { severity: 'HIGH', count: 1 }, { severity: 'CRITICAL', count: 2 },
        ],
        byStatus: [], topRules: [], topServices: [],
        recentCriticalAlerts: [{
          _id: 'a1', title: 'Payment API Failure', severity: 'CRITICAL', status: 'ACTIVE',
          serviceName: 'Payment API', environment: 'Production', matchingCount: 7, lastDetectedAt: '2026-12-19T18:00:00Z',
        }],
      },
    }
    if (url.startsWith('/dashboard/log-distribution')) return {
      data: {
        trends: [{ bucket: '2026-12-19', label: 'Dec 19', total: 120, errors: 18 }],
        bySeverity: [
          { severity: 'DEBUG', count: 10 }, { severity: 'INFO', count: 70 },
          { severity: 'WARN', count: 22 }, { severity: 'ERROR', count: 15 }, { severity: 'FATAL', count: 3 },
        ],
        topServices: [],
      },
    }
    return {
      data: {
        activities: [{
          _id: 'act1', incidentId: 'inc1', incidentReference: 'INC-0001', incidentStatus: 'INVESTIGATING',
          serviceName: 'Payment API', actorType: 'SYSTEM', actorName: 'System',
          description: 'Incident automatically created', timestamp: '2026-12-19T18:00:00Z',
        }],
      },
    }
  })
}

test('formats MTTA and MTTR durations accurately', () => {
  expect(formatDurationMetric(null)).toBe('N/A')
  expect(formatDurationMetric(45000)).toBe('45s')
  expect(formatDurationMetric(252000)).toBe('4.2 min')
  expect(formatDurationMetric(5400000)).toBe('1.5 hr')
})

test('renders KPIs, MTTA/MTTR, service health, activity, and switches date ranges', async () => {
  mockAll()
  const user = userEvent.setup()
  render(<MemoryRouter><Dashboard health={{ api: true, db: true, time: new Date() }} /></MemoryRouter>)

  await screen.findByText('4.2 min')
  expect(screen.getByText('23.8 min')).toBeTruthy()
  expect(screen.getAllByText('Payment API').length).toBeGreaterThan(0)
  expect(screen.getByText('INC-0001')).toBeTruthy()
  expect(screen.getByText('Payment API Failure')).toBeTruthy()

  await user.click(screen.getByRole('button', { name: 'Last 24h' }))
  expect(api.get).toHaveBeenCalledWith('/dashboard/overview?range=24h', expect.anything())
})

test('shows onboarding empty state for newly registered users with zero services', async () => {
  mockAll({
    ...overviewPayload,
    current: {
      totalServices: 0, operationalServices: 0, degradedServices: 0, downServices: 0,
      maintenanceServices: 0, unknownServices: 0, activeIncidents: 0, criticalIncidents: 0,
      resolvedIncidents: 0, activeAlerts: 0, criticalAlerts: 0,
    },
    range: { incidentsCreated: 0, incidentsResolved: 0, alertsTriggered: 0, totalLogs: 0, errorLogs: 0 },
    performance: { mttaMs: null, mttaSampleCount: 0, mttrMs: null, mttrSampleCount: 0 },
  })
  render(<MemoryRouter><Dashboard health={{ api: true, db: true, time: new Date() }} /></MemoryRouter>)

  await screen.findByText('No services registered yet')
  expect(screen.getAllByText('N/A')).toHaveLength(2)
})

test('displays error banner and retries on failure', async () => {
  api.get.mockRejectedValueOnce({ response: { data: { error: 'Analytics unavailable' } } })
  const user = userEvent.setup()
  render(<MemoryRouter><Dashboard health={{ api: true, db: true, time: new Date() }} /></MemoryRouter>)

  await screen.findByText('Analytics unavailable')
  mockAll()
  await user.click(screen.getByRole('button', { name: 'Retry' }))
  await screen.findByText('4.2 min')
})
