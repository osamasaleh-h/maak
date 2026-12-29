/** The hospital that /display shows without a code, as it did before there were others. */
export const DEFAULT_HOSPITAL_CODE = 'hayat';

/** Characters in the reason for visit, after trimming. */
export const REASON_LENGTH = { min: 3, max: 120 };
export const HOSPITAL_STATUSES = ['trial', 'active', 'inactive'] as const;
export type HospitalStatus = (typeof HOSPITAL_STATUSES)[number];

export const VISIT_STATUSES = [
  'registered',
  'assessed',
  'waiting',
  'called',
  'in_examination',
  'additional_tests',
  'completed',
] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

/** Stages staff can set directly. "called" and "completed" have their own endpoints with extra rules. */
export const SETTABLE_STATUSES = ['registered', 'assessed', 'waiting', 'in_examination', 'additional_tests'] as const;
/** Stages a new visit can start in. */
export const INITIAL_STATUSES = ['registered', 'assessed', 'waiting'] as const;

export const ALERT_STATUSES = ['submitted', 'acknowledged', 'under_review', 'reviewed'] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

export const USER_ROLES = ['nurse', 'admin', 'super_admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Values of the old waiting_area column, which is no longer used. Areas are now rows in `waiting_areas`. */
export const LEGACY_WAITING_AREAS = ['A', 'B'] as const;

/** 1 is the highest. Always chosen by staff, never calculated, never shown to patients. */
export const PRIORITIES = [1, 2, 3, 4, 5] as const;

export const NOTIFICATION_TYPES = ['called', 'area_changed', 'report_acknowledged', 'report_reviewed'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const LOCATION_TYPES = ['entrance', 'reception', 'assessment', 'waiting', 'exam', 'department', 'restroom', 'exit', 'corridor'] as const;

export const FEEDBACK_CATEGORIES = ['communication', 'clarity', 'accessibility', 'navigation', 'overall'] as const;

export const POLL_INTERVAL_MS = 3_000;
/** Identical taps this close together are treated as accidental; later reports are always accepted. */
export const REPORT_COOLDOWN_SECONDS = 20;
export const PATIENT_TOKEN_HOURS = 24;
export const STAFF_SESSION_HOURS = 12;
/** Custom header that cross-site forms cannot send. */
export const CSRF_HEADER = 'x-tawari-request';
