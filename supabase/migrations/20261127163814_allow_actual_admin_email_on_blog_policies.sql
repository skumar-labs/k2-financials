/*
# Allow the actual admin account email on blog policies

1. Plain-English explanation
- The admin auth user exists as `sudhir@gmail.com`, but all blog policies referenced
  `sudhirkumarsuru@gmail.com`, so every draft save / publish / delete was rejected by RLS.
- This migration updates the admin checks to accept a list of admin emails,
  including both addresses, so either account can manage the blog.

2. Tables modified
- No table changes. Only RLS policy definitions on `public.posts` and `storage.objects`.

3. Security changes
- Recreates the posts INSERT/UPDATE/DELETE policies and the SELECT policy's admin clause
  to check `(auth.jwt() ->> 'email') = ANY (admin emails)`.
- Recreates the blog-images INSERT/UPDATE/DELETE storage policies with the same check.
- Public read of published posts and public read of blog images are unchanged.

4. Important Notes
- To add or remove an admin later, edit the email list in these policies.
*/

DROP POLICY IF EXISTS "Anyone can read published posts" ON public.posts;
CREATE POLICY "Anyone can read published posts"
ON public.posts FOR SELECT
TO anon, authenticated
USING (
  status = 'published'
  OR (auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com'])
);

DROP POLICY IF EXISTS "Admin can create posts" ON public.posts;
CREATE POLICY "Admin can create posts"
ON public.posts FOR INSERT
TO authenticated
WITH CHECK ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']));

DROP POLICY IF EXISTS "Admin can update posts" ON public.posts;
CREATE POLICY "Admin can update posts"
ON public.posts FOR UPDATE
TO authenticated
USING ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']))
WITH CHECK ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']));

DROP POLICY IF EXISTS "Admin can delete posts" ON public.posts;
CREATE POLICY "Admin can delete posts"
ON public.posts FOR DELETE
TO authenticated
USING ((auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com']));

DROP POLICY IF EXISTS "Admin can upload blog images" ON storage.objects;
CREATE POLICY "Admin can upload blog images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'blog-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com'])
);

DROP POLICY IF EXISTS "Admin can replace blog images" ON storage.objects;
CREATE POLICY "Admin can replace blog images"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'blog-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com'])
)
WITH CHECK (
  bucket_id = 'blog-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com'])
);

DROP POLICY IF EXISTS "Admin can delete blog images" ON storage.objects;
CREATE POLICY "Admin can delete blog images"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'blog-images'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND (auth.jwt() ->> 'email') = ANY (ARRAY['sudhir@gmail.com', 'sudhirkumarsuru@gmail.com'])
);
