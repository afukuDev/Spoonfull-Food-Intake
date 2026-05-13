import { LTCPatient } from "./ltc-patient.model";
import { Meal } from "./meal.model";
import { Patient } from "./patient.model";

export type VlmStatus = 'pending' | 'processing' | 'done' | 'failed' | null;

export interface VlmFoodItem {
  name: string;
  category: string;
  remaining_percent?: number;
  estimated_weight_g?: number;
  confidence?: string;
}

export interface VlmResult {
  before?: { food_items: VlmFoodItem[]; total_estimated_weight_g: number };
  after?: {
    food_items: VlmFoodItem[];
    overall_remaining_percent: number;
    estimated_remaining_weight_g: number;
    intake_assessment: string;
  };
  consumed_g?: number;
  descriptor?: string;
  recommendation?: string;
  error?: string;
}

export interface IntakeRecord {
    id: number;
    patient: number | null;
    ltc_patient: number;
    meal: number;
    weight_g: number;
    volume_ml: number;
    recorded_at: string;
    recorded_by: string;
    patient_detail: Patient | null;
    ltc_patient_detail: LTCPatient | null;
    meal_detail: Meal;
    patient_identifier: string;
    image: File | null;
    depth_csv: File | null;
    meal_phase: string;
    vlm_status: VlmStatus;
    vlm_result: VlmResult | null;
    session_menu?: string[];
    meal_date?: string;
}
export interface DishTrendPoint { date: string; remaining_percent: number; }
export interface DishStat {
  name: string;
  category: string;
  avg_remaining_percent: number;
  count: number;
  trend: DishTrendPoint[];
}
