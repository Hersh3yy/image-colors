/**
 * useFeedback.js - Feedback System Composable
 * 
 * State of the feedback (correction) modal and the in-session feedback history.
 */

import { ref, computed } from 'vue';

export function useFeedback() {
  /**
   * ===================================
   * STATE MANAGEMENT
   * ===================================
   */
  const isFeedbackModalVisible = ref(false);
  const selectedMatch = ref(null);
  const feedbackHistory = ref([]);
  
  /**
   * ===================================
   * MODAL MANAGEMENT
   * ===================================
   */
  
  /**
   * Show feedback modal for a specific match
   * @param {Object} match - The color match to provide feedback for
   */
  const showFeedbackModal = (match) => {
    selectedMatch.value = match;
    isFeedbackModalVisible.value = true;
  };
  
  /**
   * Close feedback modal
   */
  const closeFeedbackModal = () => {
    isFeedbackModalVisible.value = false;
  };
  
  /**
   * ===================================
   * FEEDBACK HANDLING
   * ===================================
   */
  
  /**
   * Handle feedback submission from modals
   * Logs feedback and adds to local history
   * @param {Object} feedback - Feedback data object
   */
  const handleFeedbackSubmitted = (feedback) => {
    // Add to feedback history
    feedbackHistory.value.push({
      ...feedback,
      timestamp: new Date().toISOString()
    });
    
    // Log for debugging
    console.log('Feedback submitted:', feedback);
  };
  
  /**
   * ===================================
   * COMPUTED PROPERTIES
   * ===================================
   */
  
  /**
   * Check if there's any feedback history
   */
  const hasFeedbackHistory = computed(() => feedbackHistory.value.length > 0);
  
  /**
   * Get the latest feedback entry
   */
  const latestFeedback = computed(() => 
    feedbackHistory.value.length > 0 
      ? feedbackHistory.value[feedbackHistory.value.length - 1] 
      : null
  );
  
  /**
   * ===================================
   * PUBLIC API
   * ===================================
   */
  return {
    // State
    isFeedbackModalVisible,
    selectedMatch,
    feedbackHistory,
    
    // Getters
    hasFeedbackHistory,
    latestFeedback,
    
    // Methods
    showFeedbackModal,
    closeFeedbackModal,
    handleFeedbackSubmitted
  };
} 