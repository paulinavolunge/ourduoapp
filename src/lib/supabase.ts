import { supabase } from "@/integrations/supabase/client";

export { supabase };

export type Profile = {
  id: string;
  display_name: string;
  partner_code: string;
  partner_id: string | null;
  score: number;
  streak: number;
  last_played: string | null;
  created_at: string;
  updated_at: string;
};

export type Question = {
  id: string;
  question_text: string;
  category: string;
  mode: string;
  options: string[];
  active: boolean;
  created_at: string;
};

export type CoupleDailySession = {
  id: string;
  couple_id: string;
  question_id: string;
  date: string;
  completed: boolean;
  created_at: string;
};

export type Answer = {
  id: string;
  user_id: string;
  question_id: string;
  session_id: string;
  answer_option: string;
  created_at: string;
};
