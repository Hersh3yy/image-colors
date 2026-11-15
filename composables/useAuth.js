/**
 * useAuth.js — is this browser logged in to the app?
 *
 * The session lives in an HttpOnly cookie set by the auth function, so the page
 * can never read it; it asks the server instead. `authenticated` is null until
 * that answer is in.
 */
import { useState } from '#app';

const URL = '/.netlify/functions/auth';

export function useAuth({ fetcher } = {}) {
  const doFetch = fetcher || ((...args) => globalThis.fetch(...args));
  const state = useState('auth', () => ({ authenticated: null, configured: true, error: null, busy: false }));

  const check = async () => {
    try {
      const response = await doFetch(URL, { credentials: 'same-origin' });
      const body = await response.json();
      state.value = { ...state.value, authenticated: Boolean(body.authenticated), configured: body.configured !== false, error: null };
    } catch (error) {
      state.value = { ...state.value, authenticated: false, error: 'The server could not be reached' };
    }
    return state.value.authenticated;
  };

  const login = async (password) => {
    state.value = { ...state.value, busy: true, error: null };
    try {
      const response = await doFetch(URL, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const body = await response.json().catch(() => ({}));
      state.value = { ...state.value, busy: false, authenticated: response.ok, error: response.ok ? null : body.message || 'Could not log in' };
    } catch {
      state.value = { ...state.value, busy: false, authenticated: false, error: 'The server could not be reached' };
    }
    return state.value.authenticated;
  };

  const logout = async () => {
    try {
      await doFetch(URL, { method: 'DELETE', credentials: 'same-origin' });
    } finally {
      state.value = { ...state.value, authenticated: false };
    }
  };

  return { state, check, login, logout };
}
