ALTER TABLE public.vpn_service_ratings
  DROP CONSTRAINT IF EXISTS vpn_service_ratings_one_vote_per_user;

ALTER TABLE public.vpn_service_ratings
  ADD CONSTRAINT vpn_service_ratings_one_vote_per_service_user
  UNIQUE (service_id, telegram_id);

ALTER TABLE public.vpn_service_ratings
  ADD COLUMN IF NOT EXISTS review_text text,
  ADD COLUMN IF NOT EXISTS review_created_at timestamptz,
  ADD COLUMN IF NOT EXISTS review_updated_at timestamptz;

ALTER TABLE public.vpn_service_ratings
  ADD CONSTRAINT vpn_service_ratings_review_length_check
  CHECK (review_text IS NULL OR char_length(review_text) BETWEEN 3 AND 1000);
