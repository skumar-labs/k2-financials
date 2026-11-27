import DOMPurify from 'dompurify';
import { supabase } from './supabase';

export type PostStatus = 'draft' | 'published';

export type BlogPost = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  cover_image_url: string | null;
  content: string;
  category: string;
  tags: string[];
  status: PostStatus;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  seo_title: string | null;
  seo_description: string | null;
};

export type NewPostInput = Partial<Omit<BlogPost, 'id' | 'created_at' | 'updated_at'>> & {
  title: string;
};

export const BLOG_CATEGORIES = [
  'Tax',
  'Investments',
  'Insurance',
  'Retirement',
  'Newcomers to Canada',
] as const;

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

export function sanitizePostHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'em', 'u', 's', 'h2', 'h3', 'h4',
      'ul', 'ol', 'li', 'blockquote', 'a', 'img',
      'hr', 'figure', 'figcaption', 'span', 'div',
    ],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'target', 'rel', 'class', 'style', 'data-youtube-video'],
    FORBID_ATTR: ['onerror', 'onclick', 'onload'],
  });
}

export function readTimeMinutes(html: string): number {
  const words = html
    .replace(/<[^>]*>/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function excerptFromHtml(html: string, max = 160): string {
  const text = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max).replace(/\s+\S*$/, '')}…`;
}

export function formatDate(value: string | null): string {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-CA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function compressImage(file: File, maxWidth = 1600, quality = 0.82): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not load the image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.naturalWidth);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Your browser could not process the image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Could not compress the image.'));
          },
          'image/webp',
          quality,
        );
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadBlogImage(file: File): Promise<string> {
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id;
  if (!userId) throw new Error('Please sign in first.');

  const blob = await compressImage(file);
  const safeName = file.name
    .toLowerCase()
    .replace(/[^a-z0-9.\-_]/g, '-')
    .replace(/-+/g, '-')
    .slice(-60) || 'image.webp';
  const path = `${userId}/${Date.now()}-${safeName}`;

  const { error } = await supabase.storage
    .from('blog-images')
    .upload(path, blob, { contentType: 'image/webp', upsert: false });
  if (error) throw new Error('The image upload failed. Please try again.');

  const { data } = supabase.storage.from('blog-images').getPublicUrl(path);
  return data.publicUrl;
}

export async function listPublishedPosts(options?: {
  category?: string;
  search?: string;
  limit?: number;
}): Promise<BlogPost[]> {
  let query = supabase
    .from('posts')
    .select('*')
    .eq('status', 'published')
    .order('published_at', { ascending: false });

  if (options?.category) query = query.eq('category', options.category);
  if (options?.search) {
    const term = `%${options.search.replace(/[%,()]/g, '')}%`;
    query = query.or(`title.ilike.${term},excerpt.ilike.${term}`);
  }
  if (options?.limit) query = query.limit(options.limit);

  const { data, error } = await query;
  if (error) throw new Error('Could not load the articles.');
  return (data ?? []) as BlogPost[];
}

export async function getPostBySlug(slug: string): Promise<BlogPost | null> {
  const { data, error } = await supabase
    .from('posts')
    .select('*')
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();
  if (error) throw new Error('Could not load this article.');
  return (data as BlogPost) ?? null;
}

export async function getRelatedPosts(post: BlogPost, limit = 3): Promise<BlogPost[]> {
  const { data, error } = await supabase
    .from('posts')
    .select('*')
    .eq('status', 'published')
    .neq('id', post.id)
    .order('published_at', { ascending: false })
    .limit(limit);
  if (error) return [];
  return (data ?? []) as BlogPost[];
}

export async function listAllPosts(): Promise<BlogPost[]> {
  const { data, error } = await supabase
    .from('posts')
    .select('*')
    .order('updated_at', { ascending: false });
  if (error) throw new Error('Could not load your articles.');
  return (data ?? []) as BlogPost[];
}

export async function getPostById(id: string): Promise<BlogPost | null> {
  const { data, error } = await supabase
    .from('posts')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error('Could not load this draft.');
  return (data as BlogPost) ?? null;
}

export async function createPost(input: NewPostInput): Promise<BlogPost> {
  const { data, error } = await supabase
    .from('posts')
    .insert(input)
    .select('*')
    .single();
  if (error) throw new Error(error.code === '23505' ? 'That link name is already taken. Please change the link name.' : 'Could not save the article. Please try again.');
  return data as BlogPost;
}

export async function updatePost(id: string, input: Partial<Omit<BlogPost, 'id' | 'created_at'>>): Promise<BlogPost> {
  const { data, error } = await supabase
    .from('posts')
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error(error.code === '23505' ? 'That link name is already taken. Please change the link name.' : 'Could not save the article. Please try again.');
  return data as BlogPost;
}

export async function deletePost(id: string): Promise<void> {
  const { error } = await supabase.from('posts').delete().eq('id', id);
  if (error) throw new Error('Could not delete the article. Please try again.');
}
