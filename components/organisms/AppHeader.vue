<template>
  <div>
    <!-- Notification Banner -->
    <div v-if="notification.message" :class="[
      'transition-all duration-300 px-4 py-3 shadow-sm',
      notification.type === 'error'
        ? 'bg-red-50 text-red-700'
        : 'bg-green-50 text-green-700',
    ]">
      <div class="container mx-auto flex justify-between items-center">
        <p>{{ notification.message }}</p>
        <button @click="clearNotification" class="ml-4">×</button>
      </div>
    </div>

    <!-- Header -->
    <header class="bg-white shadow-sm sticky top-0 z-40">
      <div class="container mx-auto px-4 py-4">
        <div class="flex items-center justify-between gap-4">
          <h1 class="text-2xl font-bold text-gray-900">Color Analyzer</h1>
          <div class="flex items-center gap-2">
            <button
              @click="$emit('play')"
              class="px-3 py-1.5 bg-blue-600 text-white text-sm rounded hover:bg-blue-700"
              title="Sort colours into parent colours — every answer is kept as a judgement"
            >
              Sort colours
            </button>
            <button
              @click="$emit('evaluate')"
              class="px-3 py-1.5 bg-gray-100 text-gray-800 text-sm rounded border border-gray-300 hover:bg-gray-200"
              title="Do the comparers agree with people? Reads every judgement made against the active parent colours"
            >
              Evaluation
            </button>
            <button @click="$emit('logout')" class="px-2 py-1.5 text-sm text-gray-500 hover:text-gray-800" title="Log out of this browser">
              Log out
            </button>
          </div>
        </div>
      </div>
    </header>
  </div>
</template>

<script setup>
import { ref } from 'vue';

defineEmits(['play', 'evaluate', 'logout']);

const notification = ref({ message: "", type: "success" });

const showNotification = (message, type = "success") => {
  notification.value = { message, type };
  setTimeout(clearNotification, 5000);
};

const clearNotification = () => {
  notification.value = { message: "", type: "success" };
};

// Expose methods for parent component
defineExpose({
  showNotification
});
</script> 