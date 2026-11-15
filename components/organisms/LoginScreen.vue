<!--
  LoginScreen.vue — the app is private: one password, checked on the server.
-->
<template>
  <div class="min-h-screen flex items-center justify-center bg-gray-100 px-4">
    <form class="w-full max-w-sm bg-white rounded-lg shadow p-6 space-y-4" @submit.prevent="submit" data-testid="login-form">
      <h1 class="text-xl font-bold text-gray-900">Color Analyzer</h1>
      <p class="text-sm text-gray-600">This is a private tool. Enter the password to continue.</p>
      <label class="block text-sm font-medium text-gray-700">
        Password
        <input
          v-model="password"
          type="password"
          autocomplete="current-password"
          required
          class="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
        />
      </label>
      <p v-if="state.error" class="text-sm text-red-600" role="alert">{{ state.error }}</p>
      <p v-else-if="!state.configured" class="text-sm text-amber-700" role="alert">Login is not set up on the server yet (APP_PASSWORD and APP_SESSION_SECRET).</p>
      <button
        type="submit"
        :disabled="state.busy || !password"
        class="w-full rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {{ state.busy ? 'Checking…' : 'Log in' }}
      </button>
    </form>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { useAuth } from '@/composables/useAuth';

const emit = defineEmits(['logged-in']);
const { state, login } = useAuth();
const password = ref('');

const submit = async () => {
  if (await login(password.value)) {
    password.value = '';
    emit('logged-in');
  }
};
</script>
