export type WorkoutType =
  | 'walking'
  | 'running'
  | 'cycling'
  | 'gym'
  | 'bodyweight'
  | 'yoga'
  | 'hiit'
  | 'sports'
  | 'custom';

export interface WorkoutSetEntry {
  exercise: string;
  sets: number;
  reps: number;
  weightKg?: number;
}

export interface HealthWorkout {
  id: string;
  type: WorkoutType;
  title: string;
  durationMin: number;
  distanceKm?: number;
  sets?: WorkoutSetEntry[];
  caloriesEst?: number;
  rpeFatigue?: number; // 1-10
  isPr?: boolean;
  date: string; // YYYY-MM-DD
  createdAt: string;
}

export interface DailyStepsRecord {
  date: string;
  steps: number;
  goalSteps: number;
  activeMinutes: number;
  distanceKm: number;
  source: string;
  updatedAt: string;
}

export type VitalReadingKind =
  | 'hr'
  | 'resting_hr'
  | 'bp'
  | 'spo2'
  | 'hrv'
  | 'vo2_max'
  | 'temp_c'
  | 'resp_rate'
  | 'weight_extra';

export interface VitalReading {
  id: string;
  kind: VitalReadingKind;
  valuePrimary: number;
  valueSecondary?: number;
  unit: string;
  waistCm?: number;
  hipCm?: number;
  bodyFatPct?: number;
  muscleMassKg?: number;
  source: string;
  recordedAt: string;
}

export interface MedicationItem {
  id: string;
  name: string;
  dosage: string;
  scheduleTime: string; // HH:MM
  kind: 'medicine' | 'supplement';
  refillDate?: string;
  expiryDate?: string;
  enabled: boolean;
  notes?: string;
  todayStatus?: 'taken' | 'skipped' | 'snoozed' | 'pending';
  updatedAt: string;
}

export type HealthRecordKind =
  | 'lab_report'
  | 'prescription'
  | 'vaccination'
  | 'allergy'
  | 'doctor'
  | 'emergency_contact';

export interface HealthRecordVaultItem {
  id: string;
  kind: HealthRecordKind;
  title: string;
  subtitle?: string;
  date?: string;
  attachmentUri?: string;
  notes?: string;
  updatedAt: string;
}

export interface PreventiveReminder {
  id: string;
  kind: 'dental' | 'eye' | 'checkup' | 'posture' | 'skincare' | 'vaccine';
  title: string;
  cadenceDays: number;
  nextDueDate: string;
  enabled: boolean;
}

export interface HealthQuestStatus {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  completed: boolean;
  claimed: boolean;
}
