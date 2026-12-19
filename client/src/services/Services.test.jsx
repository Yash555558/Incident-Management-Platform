// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import Services from './Services'
import { api } from './catalog'

vi.mock('axios', () => ({ default: { create: () => ({
  get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(),
}) } }))

const item = {
  _id: '123', name: 'Accounts', category: 'Backend API', environment: 'Production',
  tags: ['identity'], status: 'Unknown', description: 'Account actions',
  createdAt: '2026-12-01', updatedAt: '2026-12-02', endpoint: 'https://example.com',
}
const list = {
  services: [item], summary: { total: 1, counts: { Unknown: 1 } },
  pagination: { page: 1, total: 1, pages: 1 },
}
function Page() {
  return <Services id={useParams().id} />
}
function mount() {
  render(<MemoryRouter initialEntries={['/services']}>
    <Routes><Route path="/services/:id?" element={<Page />} /></Routes>
  </MemoryRouter>)
  return userEvent.setup()
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})
beforeEach(() => {
  api.get.mockImplementation(async url => ({ data: url === '/123' ? { service: item } : list }))
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

test('empty state, client validation, duplicate error and successful creation', async () => {
  api.get.mockResolvedValueOnce({ data: { ...list, services: [], summary: { total: 0, counts: {} } } })
  api.post.mockRejectedValueOnce({ response: { data: { error: 'Duplicate service' } } }).mockResolvedValue({})
  const user = mount()
  await user.click(await screen.findByText('Get started'))
  const form = within(screen.getByRole('dialog'))
  await user.type(form.getByLabelText('Service name'), '   ')
  await user.selectOptions(form.getByLabelText('Category'), item.category)
  await user.selectOptions(form.getByLabelText('Environment'), item.environment)
  const submit = form.getByRole('button', { name: 'Add service' })
  await user.click(submit)
  expect(api.post).not.toHaveBeenCalled()
  await user.type(form.getByLabelText('Service name'), item.name)
  await user.type(form.getByLabelText('Tags'), 'identity, core')
  await user.click(submit)
  await screen.findByText('Duplicate service')
  await user.click(submit)
  await screen.findByText('Service added.')
  expect(api.post).toHaveBeenCalledWith('', {
    name: item.name, environment: item.environment, category: item.category,
    description: '', tags: ['identity', 'core'], endpoint: '',
  })
  await screen.findByText('Accounts')
})

test('details, keyboard actions, manual status update and confirmed delete', async () => {
  const user = mount()
  await user.click(await screen.findByText('Accounts'))
  await screen.findByText(item.endpoint)
  const actions = screen.getByRole('button', { name: 'Actions for Accounts' })
  actions.focus()
  await user.keyboard('{Enter}{Escape}')
  expect(screen.queryByText('Edit service')).toBeNull()
  await user.click(actions)
  await user.click(screen.getByText('Edit service'))
  await user.selectOptions(screen.getByLabelText('Status'), 'Down')
  await user.click(screen.getByText('Save changes'))
  expect(api.patch).toHaveBeenCalledWith('/123', { status: 'Down' })
  await user.click(await screen.findByRole('button', { name: 'Actions for Accounts' }))
  await user.click(screen.getByText('Delete service'))
  expect(api.delete).not.toHaveBeenCalled()
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete service' }))
  expect(api.delete).toHaveBeenCalledWith('/123')
  await screen.findByText('Service deleted.')
})

test('search, filter, sort and page changes drive API queries', async () => {
  api.get.mockResolvedValue({ data: { ...list, pagination: { page: 1, total: 15, pages: 2 } } })
  const user = mount()
  await user.type(screen.getByLabelText('Search services'), 'Accounts{Enter}')
  await user.selectOptions(screen.getByLabelText('Filter by status'), 'Unknown')
  await user.selectOptions(screen.getByLabelText('Sort services'), 'name:asc')
  await user.click(await screen.findByText('Next'))
  await waitFor(() => expect(api.get).toHaveBeenLastCalledWith(
    '?search=Accounts&status=Unknown&sort=name&order=asc&page=2', expect.anything()))
})

test('failed loads can be retried', async () => {
  api.get.mockRejectedValueOnce(new Error())
  const user = mount()
  await user.click(await screen.findByText('Retry'))
  await screen.findByText('Accounts')
})
