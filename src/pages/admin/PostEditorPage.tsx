import { useCallback, useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import Image from '@tiptap/extension-image';
import Youtube from '@tiptap/extension-youtube';
import {
  ArrowLeft, Bold, Minus, Check, ChevronDown, Heading2, Heading3, ImagePlus,
  Italic, Link2, List, ListOrdered, Loader2, Quote, Redo2, Underline as UnderlineIcon,
  Undo2, AlignLeft, AlignCenter, AlignRight, X, Youtube as YoutubeIcon,
} from 'lucide-react';
import {
  BLOG_CATEGORIES, createPost, excerptFromHtml, getPostById, slugify, updatePost,
  uploadBlogImage, type BlogPost,
} from '@/lib/blog';

type ToolbarProps = { editor: NonNullable<ReturnType<typeof useEditor>> };

function ToolbarButton({ active, onClick, label, children }: { active: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${active ? 'bg-teal text-white' : 'text-dark hover:bg-light-teal'}`}
    >
      {children}
    </button>
  );
}

function Toolbar({ editor, onImagePick, imageUploading }: ToolbarProps & { onImagePick: () => void; imageUploading: boolean }) {
  const addLink = () => {
    const previous = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('Paste the link address (https://…)', previous ?? 'https://');
    if (url === null) return;
    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url, target: '_blank' }).run();
  };

  const addYoutube = () => {
    const url = window.prompt('Paste the YouTube video address (https://www.youtube.com/watch?v=…)');
    if (!url) return;
    editor.commands.setYoutubeVideo({ src: url, width: 840, height: 472 });
  };

  return (
    <div className="sticky top-2 z-20 flex flex-wrap items-center gap-1 rounded-2xl border border-dark/10 bg-white p-2 shadow-sm">
      <ToolbarButton active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} label="Heading"><Heading2 size={17} /></ToolbarButton>
      <ToolbarButton active={editor.isActive('heading', { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} label="Subheading"><Heading3 size={17} /></ToolbarButton>
      <ToolbarButton active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} label="Bold"><Bold size={17} /></ToolbarButton>
      <ToolbarButton active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} label="Italic"><Italic size={17} /></ToolbarButton>
      <ToolbarButton active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()} label="Underline"><UnderlineIcon size={17} /></ToolbarButton>
      <ToolbarButton active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()} label="Bullet list"><List size={17} /></ToolbarButton>
      <ToolbarButton active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()} label="Numbered list"><ListOrdered size={17} /></ToolbarButton>
      <ToolbarButton active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()} label="Quote"><Quote size={17} /></ToolbarButton>
      <ToolbarButton active={editor.isActive('link')} onClick={addLink} label="Link"><Link2 size={17} /></ToolbarButton>
      <ToolbarButton active={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()} label="Align left"><AlignLeft size={17} /></ToolbarButton>
      <ToolbarButton active={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()} label="Align center"><AlignCenter size={17} /></ToolbarButton>
      <ToolbarButton active={editor.isActive({ textAlign: 'right' })} onClick={() => editor.chain().focus().setTextAlign('right').run()} label="Align right"><AlignRight size={17} /></ToolbarButton>
      <ToolbarButton active={false} onClick={() => editor.chain().focus().setHorizontalRule().run()} label="Divider line"><Minus size={17} /></ToolbarButton>
      <ToolbarButton active={imageUploading} onClick={onImagePick} label="Insert image"><span className="relative flex items-center">{imageUploading ? <Loader2 size={17} className="animate-spin" /> : <ImagePlus size={17} />}</span></ToolbarButton>
      <ToolbarButton active={false} onClick={addYoutube} label="Add YouTube video"><YoutubeIcon size={17} /></ToolbarButton>
      <span className="mx-1 h-6 w-px bg-dark/10" />
      <ToolbarButton active={false} onClick={() => editor.chain().focus().undo().run()} label="Undo"><Undo2 size={17} /></ToolbarButton>
      <ToolbarButton active={false} onClick={() => editor.chain().focus().redo().run()} label="Redo"><Redo2 size={17} /></ToolbarButton>
    </div>
  );
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export default function PostEditorPage() {
  const urlId = window.location.pathname.split('/').pop() ?? '';
  const isNew = urlId === 'new';
  const [postId] = useState<string | null>(isNew ? null : urlId);

  const [loaded, setLoaded] = useState(isNew);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [excerpt, setExcerpt] = useState('');
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [category, setCategory] = useState<string>('Tax');
  const [tagsInput, setTagsInput] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [status, setStatus] = useState<'draft' | 'published'>('draft');
  const [content, setContent] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [inlineImageUploading, setInlineImageUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const initialRef = useRef<Record<string, unknown>>({});
  const dirtyRef = useRef(false);
  const editorRef = useRef<{ getHTML: () => string } | null>(null);
  const inlineImageInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Underline,
      Link.configure({ openOnClick: false, autolink: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Image.configure({ inline: false }),
      Youtube.configure({ controls: true, nocookie: true }),
    ],
    content: '',
    onUpdate: ({ editor: instance }) => {
      const html = instance.getHTML();
      setContent(html);
      dirtyRef.current = true;
      setSaveState('idle');
    },
    editorProps: {
      attributes: { class: 'prose prose-teal prose-headings:font-display focus:outline-none min-h-[420px] max-w-none px-1' },
    },
  });

  useEffect(() => { editorRef.current = editor ?? null; }, [editor]);

  useEffect(() => {
    document.title = isNew ? 'New post — K2 Financials' : 'Edit post — K2 Financials';
    if (isNew) {
      initialRef.current = {};
      return;
    }
    let active = true;
    getPostById(urlId)
      .then((post) => {
        if (!active || !post) return;
        setTitle(post.title);
        setSlug(post.slug);
        setSlugEdited(true);
        setExcerpt(post.excerpt ?? '');
        setCoverUrl(post.cover_image_url);
        setCategory(post.category);
        setTagsInput(post.tags.join(', '));
        setSeoTitle(post.seo_title ?? '');
        setSeoDescription(post.seo_description ?? '');
        setStatus(post.status);
        setContent(post.content);
        initialRef.current = { ...post };
        dirtyRef.current = false;
        setLoaded(true);
      })
      .catch(() => {
        if (active) setActionError('We could not load this article. Please go back and try again.');
      });
    return () => { active = false; };
  }, [isNew, urlId]);

  useEffect(() => {
    if (!loaded || !editor) return;
    editor.commands.setContent(content || '<p></p>');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const currentTitle = useRef(title);
  currentTitle.current = title;
  const currentSlug = useRef(slug);
  currentSlug.current = slug;
  const currentExcerpt = useRef(excerpt);
  currentExcerpt.current = excerpt;
  const currentCategory = useRef(category);
  currentCategory.current = category;
  const currentTags = useRef(tagsInput);
  currentTags.current = tagsInput;
  const currentCover = useRef(coverUrl);
  currentCover.current = coverUrl;
  const currentStatus = useRef(status);
  currentStatus.current = status;
  const currentSeo = useRef({ seoTitle, seoDescription });
  currentSeo.current = { seoTitle, seoDescription };
  const currentPostId = useRef(postId);
  currentPostId.current = postId;

  const buildPayload = useCallback((): Record<string, unknown> | null => {
    const html = editorRef.current?.getHTML() ?? content;
    const effectiveTitle = currentTitle.current.trim();
    if (!effectiveTitle) {
      setActionError('Give your article a title first.');
      return null;
    }
    const tags = currentTags.current.split(',').map((tag) => tag.trim()).filter(Boolean);
    const payload: Record<string, unknown> = {
      title: effectiveTitle,
      slug: currentSlug.current.trim() || slugify(effectiveTitle),
      excerpt: currentExcerpt.current.trim() || excerptFromHtml(html),
      cover_image_url: currentCover.current ?? '',
      content: html,
      category: currentCategory.current,
      tags,
      status: currentStatus.current,
      seo_title: currentSeo.current.seoTitle.trim(),
      seo_description: currentSeo.current.seoDescription.trim(),
    };
    if (currentStatus.current === 'published') payload.published_at = new Date().toISOString();
    return payload;
  }, [content]);

  const save = useCallback(
    async (nextStatus?: 'draft' | 'published'): Promise<boolean> => {
      const payload = buildPayload();
      if (!payload) return false;
      if (nextStatus) payload.status = nextStatus;
      setSaveState('saving');
      setSaveError(null);
      try {
        let saved: BlogPost;
        if (currentPostId.current) {
          saved = await updatePost(currentPostId.current, payload);
        } else {
          saved = await createPost(payload as { title: string });
          currentPostId.current = saved.id;
          window.history.replaceState(null, '', `/admin/posts/${saved.id}`);
        }
        setStatus(saved.status);
        initialRef.current = { ...saved };
        dirtyRef.current = false;
        setSaveState('saved');
        return true;
      } catch (cause) {
        setSaveState('error');
        setSaveError(cause instanceof Error ? cause.message : 'Could not save the article.');
        return false;
      }
    },
    [buildPayload],
  );

  useEffect(() => {
    if (!loaded) return;
    const interval = setInterval(() => {
      if (!dirtyRef.current) return;
      save();
    }, 30_000);
    return () => clearInterval(interval);
  }, [loaded, save]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, []);

  const handleCoverFile = async (file: File | undefined) => {
    if (!file) return;
    setCoverUploading(true);
    setActionError(null);
    try {
      const url = await uploadBlogImage(file);
      setCoverUrl(url);
      dirtyRef.current = true;
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'The image upload failed.');
    } finally {
      setCoverUploading(false);
    }
  };

  const handleInlineImage = async (file: File | undefined) => {
    if (!file || !editor) return;
    setInlineImageUploading(true);
    try {
      const url = await uploadBlogImage(file);
      editor.chain().focus().setImage({ src: url }).run();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'The image upload failed.');
    } finally {
      setInlineImageUploading(false);
    }
  };

  const publish = async () => {
    const ok = await save('published');
    if (ok) window.location.href = '/admin/posts';
  };

  const saveDraft = async () => {
    const ok = await save('draft');
    if (ok) window.location.href = '/admin/posts';
  };

  const preview = async () => {
    const ok = await save();
    if (ok) {
      const target = slugRef.current || slugify(currentTitle.current);
      window.open(`/blog/${target}`, '_blank');
    }
  };

  const slugRef = useRef('');
  slugRef.current = slug;

  if (!loaded && !actionError) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-3 bg-cream text-sm font-semibold text-muted">
        <Loader2 size={18} className="animate-spin text-teal" /> Loading your article…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream text-dark">
      <header className="sticky top-0 z-40 border-b border-dark/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-5 py-4 lg:px-8">
          <div className="flex items-center gap-4">
            <a href="/admin/posts" aria-label="Back to your articles" className="flex h-10 w-10 items-center justify-center rounded-full border border-dark/15 transition-colors hover:border-teal"><ArrowLeft size={17} /></a>
            <span className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-muted">{status === 'published' ? 'Published' : 'Draft'}</span>
            <span className="flex items-center gap-1.5 text-[11px] font-bold">
              {saveState === 'saving' && <><Loader2 size={13} className="animate-spin text-teal" /> Saving…</>}
              {saveState === 'saved' && <><Check size={13} className="text-teal" /> Saved ✓</>}
              {saveState === 'error' && <span className="text-[#9d342c]">Save failed</span>}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={saveDraft} className="rounded-full border border-dark/15 px-5 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.12em] transition-colors hover:border-teal hover:text-teal">Save draft</button>
            <button type="button" onClick={preview} className="rounded-full border border-dark/15 px-5 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.12em] transition-colors hover:border-teal hover:text-teal">Preview</button>
            <button type="button" onClick={publish} className="rounded-full bg-accent px-6 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-dark shadow-[0_10px_26px_rgba(61,220,132,0.28)] transition-all hover:-translate-y-0.5 hover:bg-teal hover:text-white">Publish</button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1400px] gap-8 px-5 py-8 lg:grid-cols-[1.7fr_1fr] lg:px-8">
        <div className="space-y-6">
          {actionError && <p className="rounded-2xl bg-[#fce8e6] px-5 py-4 text-sm font-semibold text-[#9d342c]">{actionError}</p>}
          {saveError && <p className="rounded-2xl bg-[#fce8e6] px-5 py-4 text-sm font-semibold text-[#9d342c]">{saveError}</p>}

          <div className="rounded-[24px] border border-dark/10 bg-white p-6 sm:p-8">
            <label className="field"><span>Title</span>
              <input
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  dirtyRef.current = true;
                  setSaveState('idle');
                  if (!slugEdited) setSlug(slugify(event.target.value));
                }}
                placeholder="Give your article a clear title…"
                className="!border-transparent !bg-transparent !px-0 font-display !text-3xl font-extrabold !tracking-[-0.04em] focus:!border-transparent sm:!text-4xl"
              />
            </label>
            <label className="field mt-6"><span>Link name (used in the web address)</span>
              <input
                value={slug}
                onChange={(event) => { setSlug(slugify(event.target.value)); setSlugEdited(true); dirtyRef.current = true; }}
                placeholder="my-article"
              />
            </label>
          </div>

          <div
            onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => { event.preventDefault(); setDragOver(false); handleCoverFile(event.dataTransfer.files?.[0]); }}
            className={`rounded-[24px] border-2 border-dashed bg-white p-6 transition-colors ${dragOver ? 'border-teal bg-light-teal/50' : 'border-dark/15'}`}
          >
            <div className="flex flex-col items-center gap-4 text-center">
              {coverUploading ? (
                <div className="flex items-center gap-2 text-sm font-semibold text-muted"><Loader2 size={16} className="animate-spin text-teal" /> Uploading image…</div>
              ) : coverUrl ? (
                <>
                  <img src={coverUrl} alt="Cover preview" className="aspect-[16/7] w-full rounded-2xl object-cover" />
                  <div className="flex gap-2">
                    <button type="button" onClick={() => coverInputRef.current?.click()} className="rounded-full border border-dark/15 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.12em] hover:border-teal">Replace image</button>
                    <button type="button" onClick={() => { setCoverUrl(null); dirtyRef.current = true; }} aria-label="Remove cover image" className="flex h-9 w-9 items-center justify-center rounded-full border border-dark/15 text-[#9d342c] hover:bg-[#fce8e6]"><X size={15} /></button>
                  </div>
                </>
              ) : (
                <>
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-light-teal text-teal"><ImagePlus size={22} /></span>
                  <div>
                    <p className="font-display text-base font-bold">Add a cover image</p>
                    <p className="mt-1 text-xs text-muted">Drag a photo here, or choose a file. Large photos are shrunk automatically.</p>
                  </div>
                  <button type="button" onClick={() => coverInputRef.current?.click()} className="rounded-full bg-teal px-5 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white hover:bg-dark">Choose image</button>
                </>
              )}
              <input ref={coverInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { handleCoverFile(event.target.files?.[0]); event.target.value = ''; }} />
            </div>
          </div>

          {editor && (
            <div className="space-y-2">
              <Toolbar editor={editor} onImagePick={() => inlineImageInputRef.current?.click()} imageUploading={inlineImageUploading} />
              <input ref={inlineImageInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { handleInlineImage(event.target.files?.[0]); event.target.value = ''; }} />
              <div className="rounded-[24px] border border-dark/10 bg-white p-4 sm:p-6">
                <EditorContent editor={editor} />
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-[24px] border border-dark/10 bg-white p-6">
            <label className="field"><span>Category</span>
              <select value={category} onChange={(event) => { setCategory(event.target.value); dirtyRef.current = true; }}>
                {BLOG_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
              </select>
            </label>
            <label className="field mt-5"><span>Tags (separate with commas)</span>
              <input value={tagsInput} onChange={(event) => { setTagsInput(event.target.value); dirtyRef.current = true; }} placeholder="RRSP, first home, taxes" />
            </label>
            <label className="field mt-5"><span>Short summary</span>
              <textarea value={excerpt} onChange={(event) => { setExcerpt(event.target.value); dirtyRef.current = true; }} rows={4} placeholder="A one or two sentence teaser shown on the blog page. Left empty, we write one for you." />
            </label>
          </div>

          <div className="rounded-[24px] border border-dark/10 bg-white">
            <button type="button" onClick={() => setShowAdvanced(!showAdvanced)} className="flex w-full items-center justify-between px-6 py-5 text-left">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-muted">Advanced — Google search preview</span>
              <ChevronDown size={16} className={`transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
            </button>
            {showAdvanced && (
              <div className="space-y-5 border-t border-dark/10 px-6 py-5">
                <label className="field"><span>Google title</span><input value={seoTitle} onChange={(event) => { setSeoTitle(event.target.value); dirtyRef.current = true; }} placeholder="Same as the article title by default" /></label>
                <label className="field"><span>Google description</span><textarea value={seoDescription} onChange={(event) => { setSeoDescription(event.target.value); dirtyRef.current = true; }} rows={3} placeholder="Shown under the title in search results. Left empty, we use your summary." /></label>
              </div>
            )}
          </div>

          <div className="rounded-[24px] bg-dark p-6 text-white">
            <p className="text-sm leading-6 text-white/70">
              Everything saves automatically while you write. Tap <strong className="text-white">Save draft</strong> to keep it private, or <strong className="text-white">Publish</strong> when it’s ready for the website.
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}
