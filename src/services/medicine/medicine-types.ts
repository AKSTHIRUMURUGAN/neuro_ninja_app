export type MedicationForm =
  | 'tablet'
  | 'capsule'
  | 'syrup'
  | 'drops'
  | 'vitamin'
  | 'inhaler'
  | 'injection'
  | 'other';

export type MedicationUnit = 'tab' | 'cap' | 'mg' | 'ml' | 'drops' | 'puffs' | 'unit';

export type FoodTiming =
  | 'before_food'
  | 'with_food'
  | 'after_food'
  | 'empty_stomach'
  | 'anytime';

export type ScheduleType = 'daily_times' | 'specific_days' | 'interval_hours' | 'as_needed';

export type MedicationColorKey =
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'warning'
  | 'success'
  | 'danger'
  | 'info';

export type DoseStatus = 'pending' | 'taken' | 'skipped' | 'snoozed' | 'missed';

export type TimeBucket = 'morning' | 'afternoon' | 'evening' | 'night' | 'as_needed';

export interface Medication {
  id: string;
  name: string;
  activeIngredient?: string | null;
  form: MedicationForm;
  colorKey: MedicationColorKey;
  dosageAmount: number;
  dosageUnit: MedicationUnit;
  foodTiming: FoodTiming;
  scheduleType: ScheduleType;
  /** HH:mm 24h strings, e.g. ["08:00", "20:00"] */
  times: string[];
  /** 0 = Sunday .. 6 = Saturday; null/empty means every day for specific_days */
  days: number[] | null;
  intervalHours: number | null;
  inventoryCount: number | null;
  refillAlertAt: number | null;
  notes: string;
  followUpNudge: boolean;
  caregiverAlertMinutes: number | null;
  startDate?: string | null; // YYYY-MM-DD optional course start
  endDate?: string | null; // YYYY-MM-DD optional course end
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MedicationLog {
  id: string;
  medicationId: string;
  scheduledTime: string | null; // "HH:mm" for scheduled, null for PRN
  dateKey: string; // "YYYY-MM-DD"
  status: Exclude<DoseStatus, 'pending'>;
  takenAtIso: string | null;
  snoozeUntilIso: string | null;
  note: string;
  createdAt: string;
}

export interface ScheduledDoseSlot {
  slotKey: string; // `${medication.id}_${dateKey}_${scheduledTime}`
  medication: Medication;
  dateKey: string;
  scheduledTime: string | null; // null for PRN
  bucket: TimeBucket;
  status: DoseStatus;
  log: MedicationLog | null;
  isLowStock: boolean;
}

export interface MedicineAdherenceDay {
  dateKey: string;
  scheduled: number;
  taken: number;
  skipped: number;
  rate: number; // 0..100, -1 if nothing scheduled
}

export interface MedicineAdherenceStats {
  days: number;
  totalScheduled: number;
  totalTaken: number;
  totalSkipped: number;
  adherenceRate: number; // 0..100
  currentStreak: number;
  dailyHistory: MedicineAdherenceDay[];
  perMedication: {
    medicationId: string;
    name: string;
    form: MedicationForm;
    scheduled: number;
    taken: number;
    rate: number;
  }[];
}

export interface CreateMedicationInput {
  id?: string;
  name: string;
  activeIngredient?: string | null;
  form: MedicationForm;
  colorKey: MedicationColorKey;
  dosageAmount: number;
  dosageUnit: MedicationUnit;
  foodTiming: FoodTiming;
  scheduleType: ScheduleType;
  times: string[];
  days?: number[] | null;
  intervalHours?: number | null;
  inventoryCount?: number | null;
  refillAlertAt?: number | null;
  notes?: string;
  followUpNudge?: boolean;
  caregiverAlertMinutes?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  isActive?: boolean;
}

export const MEDICATION_FORM_META: Record<
  MedicationForm,
  { label: string; icon: string; defaultUnit: MedicationUnit }
> = {
  tablet: { label: 'Tablet', icon: 'pill', defaultUnit: 'tab' },
  capsule: { label: 'Capsule', icon: 'capsule', defaultUnit: 'cap' },
  syrup: { label: 'Syrup', icon: 'bottle-tonic-outline', defaultUnit: 'ml' },
  drops: { label: 'Drops', icon: 'water-outline', defaultUnit: 'drops' },
  vitamin: { label: 'Vitamin', icon: 'star-circle-outline', defaultUnit: 'tab' },
  inhaler: { label: 'Inhaler', icon: 'lungs', defaultUnit: 'puffs' },
  injection: { label: 'Injection', icon: 'needle', defaultUnit: 'unit' },
  other: { label: 'Other', icon: 'medical-bag', defaultUnit: 'unit' },
};

export const FOOD_TIMING_LABELS: Record<FoodTiming, string> = {
  before_food: 'Before food',
  with_food: 'With food',
  after_food: 'After food',
  empty_stomach: 'Empty stomach',
  anytime: 'Anytime',
};

export const TIME_BUCKET_META: Record<
  TimeBucket,
  { label: string; icon: string; order: number }
> = {
  morning: { label: 'Morning', icon: 'weather-sunset-up', order: 0 },
  afternoon: { label: 'Afternoon', icon: 'weather-sunny', order: 1 },
  evening: { label: 'Evening', icon: 'weather-sunset-down', order: 2 },
  night: { label: 'Night', icon: 'weather-night', order: 3 },
  as_needed: { label: 'As Needed (PRN)', icon: 'lightning-bolt-outline', order: 4 },
};
