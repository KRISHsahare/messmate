export type MealType = "breakfast" | "lunch" | "dinner";
export type Role = "student" | "admin";
export type ReportCategory =
  | "food_quality"
  | "hygiene"
  | "staff"
  | "timing"
  | "other";
export type ReportStatus = "open" | "in_progress" | "resolved";
export type Accent = "orange" | "green" | "violet" | "rose";

export type Mess = {
  id: string;
  name: string;
  location: string;
  address: string;
  price_per_meal: number;
  tagline: string;
  accent: Accent;
};

export type Menu = {
  id: string;
  mess_id: string;
  date: string;
  meal_type: MealType;
  items: string[];
};

export type Report = {
  id: string;
  user_id: string;
  mess_id: string;
  category: ReportCategory;
  description: string;
  status: ReportStatus;
  created_at: string;
  updated_at: string;
};
