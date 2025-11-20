-- Create profiles table for user data
CREATE TABLE public.profiles (
  id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  display_name TEXT NOT NULL,
  partner_code TEXT UNIQUE NOT NULL,
  partner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  score INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  last_played DATE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- RLS Policies for profiles
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can view their partner's profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = partner_id);

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);

CREATE POLICY "Users can insert their own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

-- Create questions table
CREATE TABLE public.questions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  question_text TEXT NOT NULL,
  category TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'daily',
  options JSONB NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS for questions (public read access)
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active questions"
  ON public.questions FOR SELECT
  USING (active = true);

-- Create couple_daily_sessions table
CREATE TABLE public.couple_daily_sessions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  couple_id UUID NOT NULL,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(couple_id, date)
);

-- Enable RLS
ALTER TABLE public.couple_daily_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their couple sessions"
  ON public.couple_daily_sessions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() 
      AND (id = couple_id OR partner_id = couple_id)
    )
  );

CREATE POLICY "Users can create couple sessions"
  ON public.couple_daily_sessions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() 
      AND (id = couple_id OR partner_id = couple_id)
    )
  );

CREATE POLICY "Users can update their couple sessions"
  ON public.couple_daily_sessions FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles 
      WHERE id = auth.uid() 
      AND (id = couple_id OR partner_id = couple_id)
    )
  );

-- Create answers table
CREATE TABLE public.answers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.couple_daily_sessions(id) ON DELETE CASCADE,
  answer_option TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view answers in their sessions"
  ON public.answers FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.couple_daily_sessions cds
      JOIN public.profiles p ON (p.id = auth.uid() AND (p.id = cds.couple_id OR p.partner_id = cds.couple_id))
      WHERE cds.id = session_id
    )
  );

CREATE POLICY "Users can insert their own answers"
  ON public.answers FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Function to auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Generate unique partner code (8 character alphanumeric)
  INSERT INTO public.profiles (id, display_name, partner_code)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'display_name', 'User'),
    UPPER(SUBSTRING(MD5(RANDOM()::TEXT) FROM 1 FOR 8))
  );
  RETURN NEW;
END;
$$;

-- Trigger to create profile on user signup
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Trigger for profiles updated_at
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Seed questions (20 fun, playful questions for couples)
INSERT INTO public.questions (question_text, category, mode, options) VALUES
  ('What would be our ideal vacation?', 'fun', 'daily', '["Beach resort", "Mountain adventure", "City exploration", "Cozy staycation"]'),
  ('How do you like your eggs?', 'fun', 'daily', '["Scrambled", "Fried", "Poached", "Boiled"]'),
  ('If we got a pet together, what would it be?', 'fun', 'daily', '["Dog", "Cat", "Bird", "Fish"]'),
  ('What''s your go-to comfort food?', 'fun', 'daily', '["Pizza", "Ice cream", "Mac and cheese", "Chocolate"]'),
  ('What time do you prefer for date night?', 'fun', 'daily', '["Breakfast", "Lunch", "Dinner", "Late night"]'),
  ('Pick a movie genre for tonight', 'fun', 'daily', '["Comedy", "Romance", "Action", "Horror"]'),
  ('How do you like to spend a lazy Sunday?', 'fun', 'daily', '["Netflix binge", "Outdoor activities", "Reading", "Cooking together"]'),
  ('What''s your preferred season?', 'fun', 'daily', '["Spring", "Summer", "Fall", "Winter"]'),
  ('Coffee or tea?', 'fun', 'daily', '["Coffee", "Tea", "Neither", "Both"]'),
  ('Ideal way to celebrate our anniversary?', 'deep', 'daily', '["Fancy dinner", "Surprise trip", "Quiet night at home", "Adventure activity"]'),
  ('Where should we live in 5 years?', 'future', 'daily', '["Big city", "Suburbs", "Small town", "Countryside"]'),
  ('How many kids do you envision?', 'future', 'daily', '["None", "One", "Two", "Three or more"]'),
  ('What''s more important: saving or experiences?', 'deep', 'daily', '["Saving for future", "Living in the moment", "Balanced approach", "Depends on situation"]'),
  ('Pick a superpower for us both', 'fun', 'daily', '["Flying", "Invisibility", "Time travel", "Mind reading"]'),
  ('Favorite way to show affection?', 'deep', 'daily', '["Physical touch", "Words of affirmation", "Acts of service", "Quality time"]'),
  ('Best day of the week?', 'fun', 'daily', '["Friday", "Saturday", "Sunday", "Any day together"]'),
  ('Pineapple on pizza?', 'fun', 'daily', '["Absolutely yes", "Absolutely not", "Sometimes", "Never tried it"]'),
  ('Dream car to drive together?', 'fun', 'daily', '["Sports car", "SUV", "Electric car", "Classic vintage"]'),
  ('Morning person or night owl?', 'fun', 'daily', '["Morning person", "Night owl", "Flexible", "Depends on the day"]'),
  ('What''s your love language?', 'deep', 'daily', '["Physical touch", "Quality time", "Words", "Gifts"]');

-- Insert game night questions
INSERT INTO public.questions (question_text, category, mode, options) VALUES
  ('Netflix or going out?', 'fun', 'gamenight', '["Netflix", "Going out"]'),
  ('Early bird or night owl?', 'fun', 'gamenight', '["Early bird", "Night owl"]'),
  ('Sweet or savory?', 'fun', 'gamenight', '["Sweet", "Savory"]'),
  ('Text or call?', 'fun', 'gamenight', '["Text", "Call"]'),
  ('Beach or mountains?', 'fun', 'gamenight', '["Beach", "Mountains"]');