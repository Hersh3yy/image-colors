<template>
  <header class="bg-white shadow-sm sticky top-0 z-40">
    <div class="container mx-auto px-4 py-4">
      <div class="flex items-center justify-between gap-4">
        <h1 class="text-2xl font-bold text-gray-900">Color Analyzer</h1>
        <div class="flex items-center gap-2">
          <button
            @click="$emit('training')"
            class="px-3 py-1.5 bg-gray-100 text-gray-800 text-sm rounded border border-gray-300 hover:bg-gray-200"
            title="How well the app learns from your corrections"
          >
            Training
          </button>
          <button @click="$emit('logout')" class="px-2 py-1.5 text-sm text-gray-500 hover:text-gray-800" title="Log out of this browser">
            Log out
          </button>
        </div>
      </div>
    </div>
  </header>
</template>

<script setup>
// Messages to the user are not the header's job any more: see useNotifications.
defineEmits(['training', 'logout']);
</script>
