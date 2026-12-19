// @vitest-environment jsdom
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { api } from '../alerts/catalog'
import Incidents from './Incidents'
import IncidentDetail from './IncidentDetail'

vi.mock('axios', () => ({ default: { create: () => ({
  get: vi.fn(), post: vi.fn(), patch: vi.fn(),
}) } }))
const service = { _id: 'svc', name: 'Payment API', environment: 'Production' }
const item = { _id: '123', reference: 'INC-0001', title: 'Gateway timeout', severity: 'CRITICAL',
  status: 'OPEN', source: 'AUTOMATIC', serviceName: service.name, environment: service.environment,
  metrics: { ageMs: 90000 }, createdAt: '2026-01-01T00:00:00Z', links: [] }
const data = { incidents: [item], services: [service], pagination: { page: 1, pages: 1 },
  counts: { OPEN: 1, INVESTIGATING: 0, CRITICAL: 1, RESOLVED: 0 } }
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})
afterEach(() => { cleanup(); vi.resetAllMocks() })

test('list shows real metrics and sends filters and manual incident input', async () => {
  api.get.mockResolvedValue({ data })
  api.post.mockResolvedValue({ data: { incident: item } })
  const user = userEvent.setup()
  render(<MemoryRouter><Routes><Route path="/" element={<Incidents />} />
    <Route path="/incidents/123" element={<p>Opened detail</p>} /></Routes></MemoryRouter>)
  await screen.findByText('INC-0001')
  await user.selectOptions(screen.getByLabelText('Filter by status'), 'OPEN')
  expect(api.get).toHaveBeenLastCalledWith('/incidents?status=OPEN', expect.anything())
  await user.click(screen.getByText('New incident'))
  await user.type(screen.getByLabelText('Incident title'), 'Gateway timeout')
  await user.click(screen.getByText('Create incident'))
  expect(api.post).toHaveBeenCalledWith('/incidents', expect.objectContaining({ service: 'svc', title: item.title }))
  await screen.findByText('Opened detail')
})

test('detail exposes only valid transitions, notes and final resolution', async () => {
  const incident = { ...item }
  api.get.mockImplementation(async path => path.endsWith('timeline') ? { data: { timeline: [
    { _id: 'a', description: 'Incident automatically created', timestamp: item.createdAt, actorType: 'SYSTEM' },
  ] } } : { data: { incident: { ...incident } } })
  api.patch.mockImplementation(async (path, values) => {
    Object.assign(incident, values)
    if (incident.status === 'RESOLVED') incident.resolvedAt = '2026-01-01T00:01:30Z'
  })
  const user = userEvent.setup()
  render(<MemoryRouter><IncidentDetail id="123" /></MemoryRouter>)
  await screen.findByText('Incident automatically created')
  expect(screen.queryByText('Resolve incident')).toBeNull()
  await user.click(screen.getByText('Acknowledge'))
  await user.click(await screen.findByText('Start investigation'))
  await user.type(await screen.findByLabelText('Investigation note'), 'Checking retries')
  await user.click(screen.getByText('Add note'))
  expect(api.post).toHaveBeenCalledWith('/incidents/123/comments', { comment: 'Checking retries' })
  expect(screen.getByText('Resolve incident').disabled).toBe(true)
  await user.type(screen.getByLabelText('Resolution summary'), 'Restored upstream connectivity')
  await user.click(screen.getByText('Resolve incident'))
  await screen.findByText('RESOLVED')
  expect(api.patch).toHaveBeenLastCalledWith('/incidents/123/status', {
    status: 'RESOLVED', resolutionSummary: 'Restored upstream connectivity',
  })
  expect(screen.queryByText('Add note')).toBeNull()
})
