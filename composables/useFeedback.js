/**
 * useFeedback.js — the correction modal: is it open, and for which colour.
 * The correction itself is kept as a Judgement (useJudgements), applied to the
 * image by useColorFeedback.
 */

import { ref } from 'vue';

export function useFeedback() {
  const isFeedbackModalVisible = ref(false);
  const selectedMatch = ref(null);

  /** Open the correction modal for one colour match. */
  const showFeedbackModal = (match) => {
    selectedMatch.value = match;
    isFeedbackModalVisible.value = true;
  };

  const closeFeedbackModal = () => {
    isFeedbackModalVisible.value = false;
  };

  return {
    isFeedbackModalVisible,
    selectedMatch,
    showFeedbackModal,
    closeFeedbackModal
  };
}
