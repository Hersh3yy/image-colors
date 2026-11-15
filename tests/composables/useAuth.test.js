import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { useAuth } from '@/composables/useAuth'
import LoginScreen from '@/components/organisms/LoginScreen.vue'
import { __resetNuxtState } from '#app'

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body })

describe('useAuth', () => {
  beforeEach(() => __resetNuxtState())

  it('asks the server whether this browser is logged in; unknown until it answers', async () => {
    const fetcher = vi.fn(async () => reply(200, { authenticated: true, configured: true }))
    const auth = useAuth({ fetcher })
    expect(auth.state.value.authenticated).toBeNull()
    expect(await auth.check()).toBe(true)
    expect(fetcher).toHaveBeenCalledWith('/.netlify/functions/auth', { credentials: 'same-origin' })
  })

  it('a wrong password says so; a right one logs in; logging out forgets it', async () => {
    const fetcher = vi.fn(async (url, init) => {
      if (init?.method === 'POST') return JSON.parse(init.body).password === 'right' ? reply(200, { authenticated: true }) : reply(401, { message: 'Wrong password' })
      return reply(200, { authenticated: false })
    })
    const auth = useAuth({ fetcher })
    expect(await auth.login('wrong')).toBe(false)
    expect(auth.state.value.error).toBe('Wrong password')
    expect(await auth.login('right')).toBe(true)
    expect(auth.state.value).toMatchObject({ authenticated: true, error: null })
    await auth.logout()
    expect(auth.state.value.authenticated).toBe(false)
  })

  it('an unreachable server leaves the browser logged out with a message', async () => {
    const auth = useAuth({ fetcher: vi.fn(async () => { throw new Error('offline') }) })
    expect(await auth.check()).toBe(false)
    expect(auth.state.value.error).toMatch(/could not be reached/)
  })
})

describe('LoginScreen', () => {
  beforeEach(() => __resetNuxtState())

  it('logs in with the password and tells the app', async () => {
    globalThis.fetch = vi.fn(async (url, init) => (init?.method === 'POST' ? reply(200, { authenticated: true }) : reply(200, { authenticated: false })))
    const wrapper = mount(LoginScreen)
    await wrapper.get('input[type="password"]').setValue('right')
    await wrapper.get('[data-testid="login-form"]').trigger('submit')
    await flushPromises()
    expect(wrapper.emitted('logged-in')).toHaveLength(1)
  })
})
