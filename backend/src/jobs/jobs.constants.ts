export const QUEUE_NAMES = {
  EMAIL: 'email',
  SCHEDULED: 'scheduled',
} as const;

export type ScheduledJobType =
  | 'expire-vacancy-ads'
  | 'send-tenancy-reminders'
  | 'publish-scheduled-announcements'
  | 'cleanup-old-notifications'
  | 'balance-overdue-reminders'
  | 'expire-marketplace-listings'
  | 'notify-expired-contact-unlocks'
  | 'viewing-reminders';
