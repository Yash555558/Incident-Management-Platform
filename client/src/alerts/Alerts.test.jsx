// @vitest-environment jsdom
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Alerts from './Alerts'
import { api } from './catalog'

vi.mock('axios', () => ({ default: { create: () => ({
  get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(),
}) } }))

const service = { _id: '123', name: 'Payment API', environment: 'Development' }
const rule = { _id: 'abc', service: service._id, name: 'Payment API Failure', threshold: 5,
  windowMinutes: 10, logSeverity: 'ERROR', severity: 'CRITICAL', enabled: true }
const data = { services: [service], rules: [rule], pagination: { page: 1, pages: 1 },
  counts: { ACTIVE: 1, ACKNOWLEDGED: 0, CRITICAL: 1, RESOLVED: 0 },
  alerts: [{ ...rule, title: rule.name, serviceName: service.name, environment: service.environment,
    evidence: ['evidence-id'], matchingCount: 7, status: 'ACTIVE', firstTriggeredAt: '2026-01-01',
    lastDetectedAt: '2026-01-02' }] }

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})
afterEach(() => { cleanup(); vi.resetAllMocks() })
function mount(rules) {
  api.get.mockResolvedValue({ data })
  render(<MemoryRouter><Alerts rules={rules} /></MemoryRouter>)
  return userEvent.setup()
}

test('live preview and numeric creation payload', async () => {
  const user = mount(true)
  await screen.findByText(rule.name)
  await user.click(screen.getByText('New rule'))
  const form = within(screen.getByRole('dialog'))
  await user.type(form.getByLabelText('Rule name'), 'Gateway')
  await user.clear(form.getByLabelText('Threshold'))
  await user.type(form.getByLabelText('Threshold'), '8')
  expect(form.getByText(/at least 8 ERROR logs within 10 minutes/)).toBeTruthy()
  await user.click(form.getByText('Create rule'))
  expect(api.post).toHaveBeenCalledWith('/alert-rules', expect.objectContaining({
    service: service._id, threshold: 8, windowMinutes: 10, enabled: true,
  }))
})

test('toggle and confirmation before removal', async () => {
  const user = mount(true)
  await user.click(await screen.findByRole('switch'))
  expect(api.patch).toHaveBeenCalledWith('/alert-rules/abc', { enabled: false })
  await user.click(await screen.findByText('Delete'))
  expect(api.delete).not.toHaveBeenCalled()
  await user.click(screen.getByText('Confirm deletion'))
  expect(api.delete).toHaveBeenCalledWith('/alert-rules/abc')
})

test('alert center exposes evidence and lifecycle actions', async () => {
  const user = mount(false)
  await user.click(await screen.findByText('Details'))
  expect(screen.getByText('evidence-id')).toBeTruthy()
  await user.click(screen.getByText('Done'))
  await user.click(screen.getByText('Acknowledge'))
  expect(api.patch).toHaveBeenCalledWith('/alerts/abc/acknowledge', {})
  await user.click(await screen.findByText('Resolve'))
  expect(api.patch).toHaveBeenCalledWith('/alerts/abc/resolve', {})
})
