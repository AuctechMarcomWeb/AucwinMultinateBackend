/**
 * Every 5 minutes: push an Expo notification to the assignee's phones for each
 * pending follow-up due within the next REMINDER_WINDOW_MINUTES, once.
 *
 * NOTE: In multi-tenant mode reminders are disabled by default because follow-ups
 * live in per-workspace databases. Enable per-workspace reminders by iterating
 * over Workspace.find() and calling getTenantDB() for each — left as a future enhancement.
 */
import cron   from 'node-cron';
import config from '../config/index.js';

export function startReminderJob() {
  cron.schedule('*/5 * * * *', () => {
    // Multi-tenant reminder logic: iterate workspaces → load FollowUp model per DB
    // For now, log a placeholder — extend when per-workspace push tokens are needed.
    if (process.env.NODE_ENV !== 'production') return; // skip in dev
    console.log('[reminders] tick — multi-tenant reminder scan not yet implemented');
  });
}
