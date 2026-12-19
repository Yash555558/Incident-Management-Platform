// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import AuthProvider from './Auth'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('axios', () => ({ default: { create: () => api } }))
vi.mock('./services/catalog', async importOriginal => ({
  ...await importOriginal(),
  api: { get: async () => ({ data: {
    services: [], summary: { total: 0, counts: {} }, pagination: { total: 0, page: 1, pages: 0 },
  } }) },
}))
vi.mock('./alerts/catalog', async importOriginal => ({
  ...await importOriginal(),
  api: { get: async () => ({ data: {
    incidents: [], services: [], counts: {}, pagination: { page: 1, pages: 0 },
  } }) },
}))
vi.mock('./useHealth', () => ({ useHealth: () => [{}, vi.fn()] }))

const session = { data: { user: { fullName: 'Alex Morgan' } } }
const unauthorized = { response: { status: 401 } }
function mount(path) {
  return render(<MemoryRouter initialEntries={[path]}><AuthProvider /></MemoryRouter>)
}
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

test('guests never see dashboard content while the session is checked', async () => {
  api.get.mockRejectedValue(unauthorized)
  mount('/services')
  expect(screen.queryByText('Services')).toBeNull()
  await screen.findByRole('heading', { name: 'Welcome back' })
  expect(screen.queryByText('Services')).toBeNull()
})

test('a fresh mount restores a protected page and logout redirects', async () => {
  api.get.mockResolvedValue(session)
  api.post.mockResolvedValue({})
  mount('/incidents')
  await screen.findByRole('heading', { name: 'Incidents' })
  expect(api.get).toHaveBeenCalledWith('/me', expect.anything())
  await userEvent.click(screen.getByText('Sign out'))
  expect(api.post).toHaveBeenCalledWith('/logout', {})
  await screen.findByRole('heading', { name: 'Welcome back' })
})

test('an expired session redirects on tab focus', async () => {
  api.get.mockResolvedValueOnce(session).mockRejectedValue(unauthorized)
  mount('/services')
  await screen.findByRole('heading', { name: 'Services' })
  await screen.findByText('Register your first service')
  fireEvent(window, new Event('focus'))
  await screen.findByRole('heading', { name: 'Welcome back' })
  expect(screen.getByRole('status').textContent).toMatch(/expired/)
})

test.each(['register', 'login'])('%s validates input and opens overview', async action => {
  api.get.mockRejectedValue(unauthorized)
  api.post.mockResolvedValue(session)
  mount('/' + action)
  const user = userEvent.setup()
  await screen.findByLabelText('Email address')
  if (action === 'register') await user.type(screen.getByLabelText('Full name'), 'Alex Morgan')
  await user.type(screen.getByLabelText('Email address'), 'alex@example.com')
  const password = screen.getByLabelText('Password')
  await user.type(password, 'short')
  const submit = screen.getByRole('button', { name: action === 'login' ? 'Sign in' : 'Create account' })
  await user.click(submit)
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(api.post).not.toHaveBeenCalled()
  await user.click(screen.getByLabelText('Show password'))
  expect(password.type).toBe('text')
  await user.type(password, 'longer')
  await user.click(submit)
  expect(api.post).toHaveBeenCalledWith('/' + action, expect.objectContaining({ email: 'alex@example.com' }))
  await screen.findByRole('heading', { name: 'Overview' })
})

test('one-click interactive demo button authenticates and opens demo overview', async () => {
  api.get.mockRejectedValue(unauthorized)
  api.post.mockResolvedValue({
    data: { user: { fullName: 'OpsPulse Demo Visitor', isDemo: true, isDemoTemplate: false } },
  })
  mount('/login')
  await screen.findByText('demo@opspulse.com')
  expect(screen.getByText('OpsPulseDemo2026!')).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: 'Launch Interactive Demo' }))
  expect(api.post).toHaveBeenCalledWith('/demo', {})
  await screen.findByText('Demo Workspace')
})
