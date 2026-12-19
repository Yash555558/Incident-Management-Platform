// @vitest-environment jsdom
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import LogExplorer from './LogExplorer'
import { api } from './LogDetail'
import ApiKeyPanel from '../services/ApiKeyPanel'
import { api as keys } from '../services/catalog'

vi.mock('axios', () => ({ default: { create: () => ({
  get: vi.fn(), post: vi.fn(), delete: vi.fn(),
}) } }))
const service = { _id: '123', name: 'Payment API', environment: 'Development' }
const event = {
  _id: '456', service: service._id, message: 'Payment gateway connection timeout',
  severity: 'ERROR', source: 'payment-controller', timestamp: '2026-01-01T01:00:00Z',
}
const list = {
  services: [service], logs: [event], counts: { ERROR: 1 },
  pagination: { total: 1, page: 1, pages: 1 },
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

test('filters events and fetches metadata only when a message is selected', async () => {
  api.get.mockImplementation(async url => ({ data: url === '/456' ? {
    log: { ...event, service, ingestedAt: event.timestamp, metadata: { statusCode: 504 } },
  } : list }))
  const user = userEvent.setup()
  render(<MemoryRouter><LogExplorer /></MemoryRouter>)
  await screen.findByText(event.message)
  await user.selectOptions(screen.getByLabelText('Filter by service'), '123')
  await user.selectOptions(screen.getByLabelText('Severity'), 'ERROR')
  await user.type(screen.getByLabelText('Search logs'), 'timeout{Enter}')
  expect(api.get).toHaveBeenLastCalledWith('?service=123&severity=ERROR&search=timeout', expect.anything())
  await user.click(await screen.findByText(event.message))
  expect(api.get).toHaveBeenLastCalledWith('/456', expect.anything())
  await screen.findByText(/"statusCode": 504/)
  await user.click(screen.getByLabelText('Close details'))
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('failed requests can be refreshed and empty results are explained', async () => {
  api.get.mockRejectedValueOnce(new Error()).mockResolvedValue({ data: {
    ...list, logs: [], pagination: { total: 0, pages: 0, page: 1 },
  } })
  render(<MemoryRouter><LogExplorer /></MemoryRouter>)
  await screen.findByRole('alert')
  await userEvent.click(screen.getByText('Refresh'))
  await screen.findByText('No matching events')
})

test('keys require confirmation and are removed from the DOM on dismissal', async () => {
  const user = userEvent.setup()
  keys.post.mockResolvedValue({ data: { state: { keyActive: true }, key: 'temporary-test-value' } })
  keys.delete.mockResolvedValue({ data: { state: { keyActive: false, keyRevokedAt: new Date().toISOString() } } })
  render(<MemoryRouter><ApiKeyPanel item={service} /></MemoryRouter>)
  await user.click(screen.getByText('Generate key'))
  expect(keys.post).not.toHaveBeenCalled()
  await user.click(within(screen.getByRole('dialog')).getByText('Confirm'))
  await screen.findByText('temporary-test-value')
  await user.click(screen.getByText('Done'))
  expect(screen.queryByText('temporary-test-value')).toBeNull()
  await user.click(screen.getByText('Rotate key'))
  await user.click(screen.getByText('Confirm'))
  expect(keys.post).toHaveBeenLastCalledWith('/123/api-key/rotate', {})
  await user.click(screen.getByText('Done'))
  await user.click(screen.getByText('Revoke key'))
  await user.click(screen.getByText('Confirm'))
  expect(keys.delete).toHaveBeenCalledWith('/123/api-key')
  await screen.findByText('Generate key')
})
