/*
# Create the K2 Ascenders blog foundation

1. New Tables
- `public.posts`
- `id`: UUID primary key.
- `title`: public post title.
- `slug`: editable, unique URL slug.
- `excerpt`: short summary shown in cards and metadata.
- `cover_image_url`: public cover image URL.
- `content`: editor-produced HTML article body.
- `category`: one of Tax, Investments, Insurance, Retirement, or Newcomers to Canada.
- `tags`: text array for search and filtering.
- `status`: draft or published.
- `published_at`: publication timestamp.
- `created_at`, `updated_at`: record timestamps.
- `seo_title`, `seo_description`: optional search and social metadata.

2. Storage
- Creates the public-read `blog-images` bucket.
- Limits uploads to common image formats and 5 MB per object.
- Admin uploads must use a folder named with the authenticated user's ID.

3. Security
- Enables row-level security on `public.posts`.
- Anyone may read published posts.
- Only the authenticated K2 admin email may create, edit, or delete posts.
- Anyone may read blog images, but only the authenticated K2 admin may upload, replace, or delete them.
- Grants are limited to the operations used by the public blog and admin panel.

4. Important Notes
- The frontend provides login and password reset, but no public sign-up.
- The administrator must exist in Supabase Auth with the K2 admin email before publishing.
- Draft posts are never exposed by the public read policy.
*/

CREATE TABLE IF NOT EXISTS public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT '',
  slug text NOT NULL UNIQUE,
  excerpt text NOT NULL DEFAULT '',
  cover_image_url text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Investments' CHECK (category IN ('Tax', 'Investments', 'Insurance', 'Retirement', 'Newcomers to Canada')),
  tags text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  seo_title text NOT NULL DEFAULT '',
  seo_description text NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS posts_status_published_at_idx ON public.posts (status, published_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS posts_category_idx ON public.posts (category);

CREATE OR REPLACE FUNCTION public.set_posts_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS posts_updated_at ON public.posts;
CREATE TRIGGER posts_updated_at
BEFORE UPDATE ON public.posts
FOR EACH ROW
EXECUTE FUNCTION public.set_posts_updated_at();

ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.posts TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.posts TO authenticated;

DROP POLICY IF EXISTS "Anyone can read published posts" ON public.posts;
CREATE POLICY "Anyone can read published posts"
ON public.posts FOR SELECT
TO anon, authenticated
USING (status = 'published' OR (auth.jwt() ->> 'email') = 'sudhirkumarsuru@gmail.com');

DROP POLICY IF EXISTS "Admin can create posts" ON public.posts;
CREATE POLICY "Admin can create posts"
ON public.posts FOR INSERT
TO authenticated
WITH CHECK ((auth.jwt() ->> 'email') = 'sudhirkumarsuru@gmail.com');

DROP POLICY IF EXISTS "Admin can update posts" ON public.posts;
CREATE POLICY "Admin can update posts"
ON public.posts FOR UPDATE
TO authenticated
USING ((auth.jwt() ->> 'email') = 'sudhirkumarsuru@gmail.com')
WITH CHECK ((auth.jwt() ->> 'email') = 'sudhirkumarsuru@gmail.com');

DROP POLICY IF EXISTS "Admin can delete posts" ON public.posts;
CREATE POLICY "Admin can delete posts"
ON public.posts FOR DELETE
TO authenticated
USING ((auth.jwt() ->> 'email') = 'sudhirkumarsuru@gmail.com');

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'blog-images',
  'blog-images',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Anyone can read blog images" ON storage.objects;
CREATE POLICY "Anyone can read blog images"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'blog-images');

DROP POLICY IF EXISTS "Admin can upload blog images" ON storage.objects;
CREATE POLICY "Admin can upload blog images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'blog-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (auth.jwt() ->> 'email') = 'sudhirkumarsuru@gmail.com'
);

DROP POLICY IF EXISTS "Admin can replace blog images" ON storage.objects;
CREATE POLICY "Admin can replace blog images"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'blog-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (auth.jwt() ->> 'email') = 'sudhirkumarsuru@gmail.com'
)
WITH CHECK (
  bucket_id = 'blog-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (auth.jwt() ->> 'email') = 'sudhirkumarsuru@gmail.com'
);

DROP POLICY IF EXISTS "Admin can delete blog images" ON storage.objects;
CREATE POLICY "Admin can delete blog images"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'blog-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (auth.jwt() ->> 'email') = 'sudhirkumarsuru@gmail.com'
);

REVOKE EXECUTE ON FUNCTION public.set_posts_updated_at() FROM PUBLIC, anon, authenticated;
