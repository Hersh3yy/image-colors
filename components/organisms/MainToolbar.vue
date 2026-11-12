<!-- 
  MainToolbar.vue - The main application toolbar
  
  This component displays the main application toolbar with:
  - Application title
  - About button
  - Sort colours (play mode: collects judgements)
  - Evaluation (do the comparers agree with people?)
-->

<template>
  <div class="fixed top-0 left-0 right-0 bg-gray-800 shadow-md p-2 text-white z-10 flex justify-between items-center">
    <div class="flex items-center">
      <h1 class="text-lg font-semibold">Color Analyzer</h1>
      <button 
        class="ml-2 text-gray-400 hover:text-white"
        title="About this tool"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
          <path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd" />
        </svg>
      </button>
    </div>
    <div class="flex items-center gap-2">
      <button
        @click="$emit('play')"
        class="px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700"
        title="Sort colours into parent colours — every answer is kept as a judgement"
      >
        Sort colours
      </button>
      <button
        @click="$emit('evaluate')"
        class="px-3 py-1 bg-gray-600 text-white text-sm rounded hover:bg-gray-500"
        title="Do the comparers agree with people? Reads every judgement made against the active parent colours"
      >
        Evaluation
      </button>
    </div>
  </div>
</template>

<script setup>
defineEmits(['play', 'evaluate']);
</script> 