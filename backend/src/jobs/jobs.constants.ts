export const QUEUE_NAMES = {
  EMAIL: 'email',
  SCHEDULED: 'scheduled',
} as const;

export type ScheduledJobType =
  | 'expire-vacancy-ads'
  | 'send-tenancy-reminders'
  | 'publish-scheduled-announcements'
  | 'cleanup-old-notifications';
