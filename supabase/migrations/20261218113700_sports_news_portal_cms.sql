-- Phase 1: Complete Sports News Portal CMS (Dynamic Sections + Rich Article Metadata + View Counter)
-- Preserves all existing sbk.news articles and prediction/tournament data.

CREATE TABLE IF NOT EXISTS sbk.news_sections (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text UNIQUE NOT NULL,
    name_en text NOT NULL,
    name_ml text NOT NULL,
    accent_color text NOT NULL DEFAULT '#0f3d99',
    sort_order integer NOT NULL DEFAULT 10,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE sbk.news_sections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active news sections" ON sbk.news_sections;
CREATE POLICY "Public can view active news sections" ON sbk.news_sections
    FOR SELECT
    USING (active = true);

DROP POLICY IF EXISTS "Admins have full access to news sections" ON sbk.news_sections;
CREATE POLICY "Admins have full access to news sections" ON sbk.news_sections
    FOR ALL
    USING (sbk.is_admin());

GRANT ALL ON sbk.news_sections TO sbk_app;

INSERT INTO sbk.news_sections (slug, name_en, name_ml, accent_color, sort_order, active)
VALUES
    ('football', 'Football', 'ഫുട്ബോൾ', '#0f3d99', 1, true),
    ('cricket', 'Cricket', 'ക്രിക്കറ്റ്', '#065f46', 2, true),
    ('athletics', 'Athletics', 'അത്‌ലറ്റിക്സ്', '#9a3412', 3, true),
    ('badminton', 'Badminton', 'ബാഡ്മിന്റൺ', '#5b21b6', 4, true),
    ('kabaddi', 'Kabaddi', 'കബഡി', '#b45309', 5, true),
    ('tennis', 'Tennis', 'ടെന്നീസ്', '#047857', 6, true)
ON CONFLICT (slug) DO NOTHING;

ALTER TABLE sbk.news
    ADD COLUMN IF NOT EXISTS is_breaking boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS author_credit text,
    ADD COLUMN IF NOT EXISTS image_caption_en text,
    ADD COLUMN IF NOT EXISTS image_caption_ml text,
    ADD COLUMN IF NOT EXISTS views_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION sbk.public_news_sections()
 RETURNS TABLE(id uuid, slug text, name_en text, name_ml text, accent_color text, sort_order integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'sbk', 'pg_temp'
AS $function$
    SELECT id, slug, name_en, name_ml, accent_color, sort_order
    FROM sbk.news_sections
    WHERE active = true
    ORDER BY sort_order ASC, name_en ASC;
$function$;

DROP FUNCTION IF EXISTS sbk.public_news_feed();
CREATE OR REPLACE FUNCTION sbk.public_news_feed()
 RETURNS TABLE(
   id uuid, slug text, title_en text, title_ml text, excerpt_en text, excerpt_ml text,
   image_url text, published_at timestamptz, author_name text, category text, tags text[],
   is_breaking boolean, is_featured boolean, author_credit text,
   image_caption_en text, image_caption_ml text, views_count integer
 )
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'sbk', 'pg_temp'
AS $function$
    SELECT n.id, n.slug, n.title_en, n.title_ml, n.excerpt_en, n.excerpt_ml,
           n.image_url, n.published_at, p.display_name as author_name, n.category, n.tags,
           n.is_breaking, n.is_featured, n.author_credit,
           n.image_caption_en, n.image_caption_ml, n.views_count
    FROM sbk.news n
    LEFT JOIN sbk.profiles p ON p.id = n.author_id
    WHERE n.published = true
    ORDER BY n.is_featured DESC, n.published_at DESC NULLS LAST;
$function$;

CREATE OR REPLACE FUNCTION sbk.increment_news_view(p_news_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'sbk', 'pg_temp'
AS $function$
    UPDATE sbk.news SET views_count = views_count + 1 WHERE id = p_news_id AND published = true;
$function$;

REVOKE ALL ON FUNCTION sbk.public_news_sections(), sbk.public_news_feed(), sbk.increment_news_view(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sbk.public_news_sections(), sbk.public_news_feed(), sbk.increment_news_view(uuid) TO sbk_app;

-- Create Supabase Storage bucket 'news-media' if running on Supabase
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public)
    VALUES ('news-media', 'news-media', true)
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;
