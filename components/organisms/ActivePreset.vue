<!-- ActivePreset.vue -->
<template>
    <div class="space-y-6" v-if="preset">
        <!-- Preset Controls -->
        <div class="bg-gray-50 p-4 rounded-lg">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div class="flex items-center space-x-4">
                    <h2 class="text-lg font-semibold">{{ preset.attributes.Name }}</h2>
                    <span class="text-sm text-gray-500">
                        {{ images.length }} image{{ images.length !== 1 ? 's' : '' }}
                    </span>
                    <span
                        v-if="hasUnsavedChanges"
                        class="text-xs font-medium text-amber-800 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded"
                        title="Something on screen differs from the saved preset. 'Save Changes' keeps it."
                        data-testid="unsaved-changes"
                    >
                        Unsaved changes
                    </span>
                </div>
                <div class="flex space-x-3">
                    <button
                        @click="handleSave"
                        :disabled="isBusy"
                        data-testid="save-changes"
                        class="flex items-center gap-2 px-4 py-2 rounded-lg transition-colors"
                        :class="[
                            isSaving 
                                ? 'bg-blue-500 text-white cursor-wait' 
                                : 'bg-green-500 hover:bg-green-600 text-white'
                        ]"
                    >
                        <template v-if="isSaving">
                            <svg class="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            <span>Saving... {{ uploadProgress }}</span>
                        </template>
                        <template v-else>
                            <img src="/icons/save.svg" class="w-4 h-4" alt="" />
                            <span>Save Changes</span>
                        </template>
                    </button>
                    <button @click="handleSaveAsNew" :disabled="isBusy"
                        class="px-4 py-2 bg-purple-500 text-white rounded-md hover:bg-purple-600
                        disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
                        <img src="/icons/save.svg" class="w-4 h-4" alt="" />
                        Save as New
                    </button>
                    <button @click="confirmDelete" :disabled="isBusy"
                        class="px-4 py-2 bg-red-500 text-white rounded-md hover:bg-red-600
                        disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2">
                        <img src="/icons/delete.svg" class="w-4 h-4" alt="" />
                        {{ isDeleting ? 'Deleting...' : 'Delete Preset' }}
                    </button>
                </div>
            </div>
        </div>

        <!-- Image Results -->
        <div class="space-y-4">
            <div v-for="(image, index) in images" :key="index" class="relative">
                <OrganismsImageAnalysisResult 
                    :image="image" 
                    :is-analyzing="analyzingIndex === index"
                    :parent-colors="parentColors"
                    @reanalyze="handleReanalyze(image, index)" 
                    @delete="confirmImageDelete(index)" 
                    @feedback="$emit('feedback', $event)"
                />
            </div>
        </div>

        <!-- Delete Confirmation Modal -->
        <div v-if="showDeleteModal" class="fixed inset-0 bg-black bg-opacity-50 
                  flex items-center justify-center z-50">
            <div class="bg-white rounded-lg p-6 max-w-md w-full mx-4">
                <h3 class="text-lg font-semibold mb-4">Delete Preset</h3>
                <p class="text-gray-600 mb-6">
                    Are you sure you want to delete this preset? This action cannot be undone.
                </p>
                <div class="flex justify-end space-x-3">
                    <button @click="showDeleteModal = false" :disabled="isDeleting" class="px-4 py-2 text-gray-600 hover:text-gray-900 disabled:opacity-50">
                        Cancel
                    </button>
                    <button @click="handleDelete" :disabled="isDeleting" class="px-4 py-2 bg-red-500 text-white rounded-md hover:bg-red-600 
                     disabled:opacity-50 disabled:cursor-not-allowed">
                        {{ isDeleting ? 'Deleting...' : 'Delete' }}
                    </button>
                </div>
            </div>
        </div>

        <!-- Add this modal for "Save as New" -->
        <div v-if="showSaveAsNewModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div class="bg-white rounded-lg p-6 max-w-md w-full mx-4">
                <h3 class="text-lg font-semibold mb-4">Save as New Preset</h3>
                <input v-model="newPresetName" type="text" placeholder="Enter preset name"
                    class="w-full px-3 py-2 border rounded mb-4 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                <div class="flex justify-end space-x-3">
                    <button @click="showSaveAsNewModal = false" :disabled="isCreating" class="px-4 py-2 text-gray-600 hover:text-gray-900 disabled:opacity-50">
                        Cancel
                    </button>
                    <button @click="handleSaveAsNewConfirm" :disabled="!newPresetName.trim() || isBusy"
                        class="px-4 py-2 bg-green-500 text-white rounded hover:bg-green-600 disabled:opacity-50">
                        {{ isCreating ? `Saving... ${uploadProgress}` : 'Save Preset' }}
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { usePresets } from '@/composables/usePresets'

const props = defineProps({
    preset: {
        type: Object,
        required: true
    },
    images: {
        type: Array,
        required: true
    },
    parentColors: {
        type: Array,
        default: () => []
    }
})

const emit = defineEmits(['reanalyze', 'deleteImage', 'selectImage', 'feedback'])

// Saving and deleting are done by usePresets, which resolves when the work is
// done; what is running comes from its shared status (the status bar under the
// header draws the progress bar from the same status).
const { presetStatus, hasUnsavedChanges, savePreset, saveAsPreset, deletePreset } = usePresets()
const isSaving = computed(() => presetStatus.value.isUpdating)
const isCreating = computed(() => presetStatus.value.isCreating)
const isDeleting = computed(() => presetStatus.value.isDeleting)
const isBusy = computed(() => isSaving.value || isCreating.value || isDeleting.value)
const showDeleteModal = ref(false)
const analyzingIndex = ref(-1)
const showSaveAsNewModal = ref(false)
const newPresetName = ref('')

const uploadProgress = computed(() => {
    if (!presetStatus.value.total) return ''
    const percentage = Math.round((presetStatus.value.current / presetStatus.value.total) * 100)
    return `${percentage}%`
})

const handleSave = () => savePreset(props.images)

const confirmDelete = () => {
    showDeleteModal.value = true
}

// The window stays until the preset is really gone; if it could not be
// deleted it stays open, with the reason in a message.
const handleDelete = async () => {
    if (await deletePreset()) showDeleteModal.value = false
}

const handleReanalyze = async (image, index) => {
    if (analyzingIndex.value !== -1) return

    try {
        analyzingIndex.value = index
        await emit('reanalyze', image)
    } catch (error) {
        // app.vue shows the error (handleReanalysis)
        console.error('Reanalyze failed:', error)
    } finally {
        analyzingIndex.value = -1
    }
}

const confirmImageDelete = (index) => {
    if (confirm('Are you sure you want to delete this image?')) {
        emit('deleteImage', index)
    }
}

const handleSaveAsNew = () => {
    showSaveAsNewModal.value = true
}

const handleSaveAsNewConfirm = async () => {
    if (!newPresetName.value.trim()) return

    // Closes only when the copy was written; a failed save keeps the name typed.
    if (await saveAsPreset({ name: newPresetName.value, images: props.images })) {
        showSaveAsNewModal.value = false
        newPresetName.value = ''
    }
}
</script>