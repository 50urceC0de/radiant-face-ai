
-- Face descriptors table: stores encrypted face data per user_token
CREATE TABLE public.face_descriptors (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_token TEXT NOT NULL UNIQUE,
  encrypted_descriptor TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- RLS: public read/write since we use device-generated tokens, not supabase auth
ALTER TABLE public.face_descriptors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can insert face descriptors"
  ON public.face_descriptors FOR INSERT
  TO public
  WITH CHECK (true);

CREATE POLICY "Anyone can read face descriptors"
  ON public.face_descriptors FOR SELECT
  TO public
  USING (true);

CREATE POLICY "Anyone can update face descriptors"
  ON public.face_descriptors FOR UPDATE
  TO public
  USING (true)
  WITH CHECK (true);

-- Add user_token to conversations for per-user chat scoping
ALTER TABLE public.conversations ADD COLUMN user_token TEXT;

-- Add user_token to chat_messages for easier querying
ALTER TABLE public.chat_messages ADD COLUMN user_token TEXT;
