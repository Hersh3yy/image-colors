<!--
  NotificationList.vue — draws the app's messages (useNotifications).

  Fixed under the header and above every window, so a "saved" or a "failed" is
  on screen wherever the page is scrolled. Mounted once, in app.vue.
-->
<template>
  <div
    class="fixed top-20 inset-x-0 z-[100] flex flex-col items-center gap-2 px-4 pointer-events-none"
    role="status"
    aria-live="polite"
    data-testid="notifications"
  >
    <div
      v-for="notification in notifications"
      :key="notification.id"
      class="pointer-events-auto max-w-xl w-full sm:w-auto flex items-start gap-3 px-4 py-3 rounded-lg shadow-lg border text-sm"
      :class="styles[notification.type]"
      :data-type="notification.type"
    >
      <p class="flex-1">{{ notification.message }}</p>
      <button
        type="button"
        class="opacity-70 hover:opacity-100 leading-none text-lg"
        aria-label="Close this message"
        @click="dismiss(notification.id)"
      >
        ×
      </button>
    </div>
  </div>
</template>

<script setup>
import { useNotifications } from '@/composables/useNotifications';

const { notifications, dismiss } = useNotifications();

const styles = {
  success: 'bg-green-50 border-green-200 text-green-800',
  info: 'bg-blue-50 border-blue-200 text-blue-800',
  warning: 'bg-amber-50 border-amber-200 text-amber-800',
  error: 'bg-red-50 border-red-200 text-red-800',
};
</script>
