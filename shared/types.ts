import type { AlertStatus, HospitalStatus, NotificationType, UserRole, VisitStatus } from './constants.ts';
import type { FloorPlanId } from './floor-plans.ts';
import type { Name } from './naming.ts';

export type ApiSuccess<T> = { data: T };
export type ApiFailure = { error: { code: ErrorCode; message: string; retryAfterSeconds?: number } };

export type ErrorCode =
  | 'VALIDATION'
  | 'UNAUTHENTICATED'
  | 'INVALID_CREDENTIALS'
  | 'FORBIDDEN'
  | 'CSRF'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'TOKEN_INVALID'
  | 'TOKEN_EXPIRED'
  | 'VISIT_COMPLETED'
  | 'NOT_CALLED'
  | 'VISIT_NOT_COMPLETED'
  | 'FEEDBACK_EXISTS'
  | 'OPEN_REPORTS'
  | 'REPORT_COOLDOWN'
  | 'REPORT_DISABLED'
  | 'INVALID_TRANSITION'
  | 'DEMO_DISABLED'
  | 'PLACE_INACTIVE'
  | 'PLACE_IN_USE'
  | 'NAME_TAKEN'
  | 'CODE_TAKEN'
  | 'USERNAME_TAKEN'
  | 'HOSPITAL_INACTIVE'
  | 'INTERNAL';

/** `hospital` is null only for super administrators. */
export type StaffUser = { id: number; username: string; role: UserRole; hospital: { code: string; name: Name } | null };

/** A room or waiting area with its current name. `mapKey` is null when it is not on the floor plan. */
export type Place = { id: number; mapKey: string | null; name: Name };
export type HospitalPlace = Place & { active: boolean };

/** What nurses and patients of one hospital may know about it. */
export type HospitalInfo = {
  code: string;
  name: Name;
  floorPlan: FloorPlanId;
  rooms: HospitalPlace[];
  waitingAreas: HospitalPlace[];
  /** How to reach staff, as written by the administrator. */
  contact: Name;
};

/** Everything staff see about a visit. */
export type StaffVisit = {
  id: number;
  publicVisitNumber: string;
  status: VisitStatus;
  /** What the patient reports, not a diagnosis. Only nurses of the same hospital may receive it. null when not recorded. */
  reason: string | null;
  /** False when a nurse turned off the report button for this patient. Never set or suggested by the system. */
  reportEnabled: boolean;
  priority: number | null;
  waitingArea: Place | null;
  assignedRoom: Place | null;
  registeredAt: string;
  waitingStartedAt: string | null;
  calledAt: string | null;
  completedAt: string | null;
  updatedAt: string;
  tokenActive: boolean;
  /** False when no phone has opened the QR code, so staff know to call aloud. */
  portalOpened: boolean;
  /** Reports not yet marked as reviewed. */
  openReports: number;
  /** Open reports nobody has acknowledged yet. */
  newReports: number;
};

export type NurseSummary = {
  active: number;
  waiting: number;
  recentlyCalled: number;
  pendingReports: number;
  acknowledgedReports: number;
};

export type VisitList = { visits: StaffVisit[]; summary: NurseSummary; serverTime: string };

export type VisitAccess = { visit: StaffVisit; patientUrl: string; qrDataUrl: string; expiresAt: string };

export type AlertTimeline = {
  id: number;
  status: AlertStatus;
  submittedAt: string;
  acknowledgedAt: string | null;
  reviewStartedAt: string | null;
  reviewedAt: string | null;
  /** Measured by the server, because phone clocks can be wrong. null once acknowledged. */
  unacknowledgedSeconds: number | null;
  /** The server's decision that the configured reminder time has passed. About time only, never severity. */
  overdue: boolean;
};

export type StaffAlert = AlertTimeline & {
  visitId: number;
  publicVisitNumber: string;
  /** See StaffVisit. */
  reason: string | null;
  waitingArea: Place | null;
  assignedRoom: Place | null;
  acknowledgedBy: string | null;
  reviewedBy: string | null;
};

export type HistoryEntry = {
  id: number;
  action: string;
  details: Record<string, string | number | null> | null;
  /** null when the patient did it. */
  username: string | null;
  createdAt: string;
};

/** Everything a patient sees. Priority and staff names are deliberately absent. */
export type PatientVisit = {
  publicVisitNumber: string;
  status: VisitStatus;
  waitingArea: Place | null;
  assignedRoom: Place | null;
  registeredAt: string;
  updatedAt: string;
  /** When false, the patient is told to speak to staff instead of being offered the report button. */
  reportEnabled: boolean;
  feedbackGiven: boolean;
  serverTime: string;
};

export type JourneyStage = {
  status: VisitStatus;
  state: 'completed' | 'current' | 'upcoming' | 'skipped';
  at: string | null;
};

export type PatientNotification = {
  id: number;
  type: NotificationType;
  messageAr: string;
  messageEn: string;
  createdAt: string;
  readAt: string | null;
};

type Average = { average: number | null; count: number };
/** Management numbers. Averages are null when nothing has been recorded, never 0. */
export type Analytics = {
  period: { from: string | null; to: string };
  totalVisits: number;
  waitingNow: number;
  pendingReports: number;
  waitSeconds: Average;
  acknowledgmentSeconds: Average;
  satisfaction: Average;
  /** 24 counts, one per local hour. */
  visitsByHour: number[];
  visitStatuses: { status: VisitStatus; count: number }[];
  reportStatuses: { status: AlertStatus; count: number }[];
};

/** Shown on the public waiting-room screen. Nothing else about a visit may be added here. */
export type PublicCall = { id: number; publicVisitNumber: string; room: Name; calledAt: string };
export type PublicCalls = { hospital: Name; current: PublicCall | null; recent: PublicCall[]; serverTime: string };

/** For super administrators: counts only, never a visit or a report. */
export type HospitalSummary = {
  id: number;
  code: string;
  name: Name;
  status: HospitalStatus;
  createdAt: string;
  totals: { visits: number; openVisits: number; staff: number; rooms: number };
};
