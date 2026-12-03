/**
 * useNotifications.js — the one place the app says something to the person
 * using it ("Preset saved", "Could not upload …").
 *
 * One shared list (useState), drawn once by MoleculesNotificationList, which
 * stays on screen wherever the page is scrolled. Before this there were three
 * ways to show a message (a banner above the header, a toast inside the
 * controls panel, a toast per image), and the banner sat off screen as soon as
 * the page was scrolled down.
 */

import { useState } from '#app';

/** How long a message stays, by type: an error is read slower than a "saved". */
export const NOTIFICATION_DURATION = { success: 4000, info: 6000, warning: 8000, error: 10000 };
const MAX_ON_SCREEN = 4;

let nextId = 1;

export function useNotifications() {
  const notifications = useState('notifications', () => []);

  const dismiss = (id) => {
    notifications.value = notifications.value.filter((n) => n.id !== id);
  };

  /**
   * Show a message. The same text again replaces the one on screen instead of
   * stacking; the oldest leaves when more than a few are up.
   * @param {string} message
   * @param {'success'|'info'|'warning'|'error'} [type]
   * @returns {number|null} id, for dismiss()
   */
  const notify = (message, type = 'success') => {
    const text = String(message ?? '').trim();
    if (!text) return null;
    const kind = NOTIFICATION_DURATION[type] ? type : 'success';
    const id = nextId++;
    notifications.value = [...notifications.value.filter((n) => n.message !== text), { id, message: text, type: kind }].slice(-MAX_ON_SCREEN);
    if (typeof window !== 'undefined') setTimeout(() => dismiss(id), NOTIFICATION_DURATION[kind]);
    return id;
  };

  return { notifications, notify, dismiss };
}
