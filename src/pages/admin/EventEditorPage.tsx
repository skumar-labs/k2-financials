import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ImagePlus, Loader2, Trash2, X } from 'lucide-react';
import { BlogLogo } from '@/pages/BlogLayout';
import { supabase } from '@/lib/supabase';
import {
  fromTorontoInputValue,
  renderMarkdown,
  slugify,
  toTorontoInputValue,
  type EventLocationType,
  type K2Event,
} from '@/lib/events';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export default function EventEditorPage() {
  const urlId = window.location.pathname.split('/').pop() ?? '';
  const isNew = urlId === 'new';
  const navigate = useNavigate();
  const [eventId, setEventId] = useState<string | null>(isNew ? null : urlId);

  const [loaded, setLoaded] = useState(isNew);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [startInput, setStartInput] = useState('');
  const [endInput, setEndInput] = useState('');
  const [locationType, setLocationType] = useState<EventLocationType>('in_person');
  const [venueName, setVenueName] = useState('');
  const [address, setAddress] = useState('');
  const [onlineUrl, setOnlineUrl] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [priceLabel, setPriceLabel] = useState('Free');
  const [rsvpEnabled, setRsvpEnabled] = useState(true);
  const [capacity, setCapacity] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [status, setStatus] = useState<'draft' | 'published' | 'cancelled'>('draft');
  const [recap, setRecap] = useState('');
  const [gallery, setGallery] = useState<string[]>([]);

  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState('');
  const [actionError, setActionError] = useState('');
  const [coverUploading, setCoverUploading] = useState(false);
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = isNew ? 'New event — K2 Financials' : 'Edit event — K2 Financials';
    if (isNew) {
      setLoaded(true);
      return;
    }
    let active = true;
    supabase
      .from('events')
      .select('*')
      .eq('id', urlId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) {
          if (active) setActionError('Could not load this event. Please go back and try again.');
          return;
        }
        const event = data as K2Event;
        setTitle(event.title);
        setSlug(event.slug);
        setSlugEdited(true);
        setSummary(event.summary ?? '');
        setDescription(event.description ?? '');
        setStartInput(toTorontoInputValue(event.start_at));
        setEndInput(event.end_at ? toTorontoInputValue(event.end_at) : '');
        setLocationType(event.location_type);
        setVenueName(event.venue_name ?? '');
        setAddress(event.address ?? '');
        setOnlineUrl(event.online_url ?? '');
        setCoverImage(event.cover_image ?? '');
        setPriceLabel(event.price_label ?? 'Free');
        setRsvpEnabled(event.rsvp_enabled);
        setCapacity(event.capacity != null ? String(event.capacity) : '');
        setExternalUrl(event.external_registration_url ?? '');
        setStatus(event.status);
        setRecap(event.recap ?? '');
        setGallery(event.gallery ?? []);
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [isNew, urlId]);

  useEffect(() => {
    if (!slugEdited && title) setSlug(slugify(title));
  }, [title, slugEdited]);

  const buildPayload = (): Record<string, unknown> | null => {
    const effectiveTitle = title.trim();
    if (!effectiveTitle) {
      setActionError('Give your event a title first.');
      return null;
    }
    if (!startInput) {
      setActionError('Pick a start date and time.');
      return null;
    }
    if (endInput && fromTorontoInputValue(endInput) <= fromTorontoInputValue(startInput)) {
      setActionError('The end time must be after the start time.');
      return null;
    }
    const capacityNumber = capacity.trim() ? Number.parseInt(capacity, 10) : null;
    if (capacityNumber != null && (!Number.isFinite(capacityNumber) || capacityNumber < 1)) {
      setActionError('Capacity must be a positive number, or empty for unlimited.');
      return null;
    }
    return {
      title: effectiveTitle,
      slug: slug.trim() || slugify(effectiveTitle),
      summary: summary.trim().slice(0, 200),
      description,
      start_at: fromTorontoInputValue(startInput),
      end_at: endInput ? fromTorontoInputValue(endInput) : null,
      location_type: locationType,
      venue_name: venueName.trim(),
      address: address.trim(),
      online_url: onlineUrl.trim(),
      cover_image: coverImage,
      price_label: priceLabel.trim() || 'Free',
      rsvp_enabled: rsvpEnabled,
      capacity: capacityNumber,
      external_registration_url: externalUrl.trim(),
      status,
      recap,
      gallery,
    };
  };

  const save = async (nextStatus?: 'draft' | 'published' | 'cancelled'): Promise<boolean> => {
    const payload = buildPayload();
    if (!payload) return false;
    if (nextStatus) payload.status = nextStatus;
    setSaveState('saving');
    setSaveError('');
    setActionError('');
    try {
      if (eventId) {
        const { error } = await supabase.from('events').update(payload).eq('id', eventId).select('id').single();
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from('events').insert(payload).select('id').single();
        if (error) throw error;
        const newId = (data as { id: string }).id;
        setEventId(newId);
        window.history.replaceState(null, '', `/admin/events/${newId}`);
      }
      if (nextStatus) setStatus(nextStatus);
      setSaveState('saved');
      return true;
    } catch (cause) {
      console.error('event save failed', cause);
      const code = (cause as { code?: string }).code;
      setSaveState('error');
      setSaveError(code === '23505' ? 'That link name is already taken. Please change it.' : 'Could not save the event. Please try again.');
      return false;
    }
  };

  const handleCoverFile = async (file: File | undefined) => {
    if (!file) return;
    setCoverUploading(true);
    setActionError('');
    try {
      const url = await uploadEventImage(file);
      setCoverImage(url);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'The image upload failed.');
    } finally {
      setCoverUploading(false);
    }
  };

  const handleGalleryFiles = async (files: FileList | undefined) => {
    if (!files || files.length === 0) return;
    setGalleryUploading(true);
    setActionError('');
    try {
      const uploaded: string[] = [];
      for (const file of Array.from(files)) uploaded.push(await uploadEventImage(file));
      setGallery((current) => [...current, ...uploaded]);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'An image upload failed.');
    } finally {
      setGalleryUploading(false);
    }
  };

  const publish = async () => {
    if (await save('published')) navigate('/admin/events');
  };
  const saveDraft = async () => {
    if (await save('draft')) navigate('/admin/events');
  };
  const cancelEvent = async () => {
    if (await save('cancelled')) navigate('/admin/events');
  };

  if (!loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream text-dark">
        <Loader2 size={22} className="animate-spin text-teal" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream text-dark">
      <header className="border-b border-dark/10 bg-white">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between px-5 py-4 lg:px-8">
          <BlogLogo />
          <Link to="/admin/events" className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[0.13em] text-teal transition-colors hover:text-dark"><ArrowLeft size={14} />All events</Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1100px] px-5 py-10 lg:px-8">
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.04em]">{isNew ? 'New event' : 'Edit event'}</h1>

        {(actionError || saveError) && <p className="mt-6 rounded-2xl bg-[#fce8e6] px-5 py-4 text-sm font-semibold text-[#9d342c]">{actionError || saveError}</p>}

        <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-5">
            <label className="field"><span>Event title</span><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. First-home buyer seminar" /></label>
            <label className="field"><span>Link name (URL)</span><input value={slug} onChange={(event) => { setSlug(event.target.value); setSlugEdited(true); }} placeholder="first-home-buyer-seminar" /></label>
            <label className="field"><span>Short summary (shown on cards, max 200)</span><textarea value={summary} onChange={(event) => setSummary(event.target.value)} rows={2} maxLength={200} placeholder="One or two sentences about the event." /></label>

            <div className="rounded-[20px] border border-dark/10 bg-white p-5">
              <h2 className="font-display text-lg font-extrabold tracking-[-0.03em]">Date &amp; time (Toronto)</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="field"><span>Starts</span><input type="datetime-local" value={startInput} onChange={(event) => setStartInput(event.target.value)} /></label>
                <label className="field"><span>Ends (optional)</span><input type="datetime-local" value={endInput} onChange={(event) => setEndInput(event.target.value)} /></label>
              </div>
            </div>

            <div className="rounded-[20px] border border-dark/10 bg-white p-5">
              <h2 className="font-display text-lg font-extrabold tracking-[-0.03em]">Location</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="field"><span>Type</span>
                  <select value={locationType} onChange={(event) => setLocationType(event.target.value as EventLocationType)}>
                    <option value="in_person">In person</option>
                    <option value="online">Online</option>
                    <option value="hybrid">Hybrid (both)</option>
                  </select>
                </label>
                <label className="field"><span>Venue name</span><input value={venueName} onChange={(event) => setVenueName(event.target.value)} placeholder="Community hall" /></label>
                <label className="field sm:col-span-2"><span>Street address</span><input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="123 Main St, Toronto, ON" /></label>
                <label className="field sm:col-span-2"><span>Online link (for online / hybrid)</span><input value={onlineUrl} onChange={(event) => setOnlineUrl(event.target.value)} placeholder="https://meet.google.com/…" /></label>
              </div>
            </div>

            <div className="rounded-[20px] border border-dark/10 bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-extrabold tracking-[-0.03em]">Description (markdown)</h2>
                <button type="button" onClick={() => setShowPreview(!showPreview)} className="rounded-full border border-dark/15 px-4 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] transition-colors hover:border-teal hover:text-teal">{showPreview ? 'Edit' : 'Preview'}</button>
              </div>
              {showPreview ? (
                <div className="prose-k2 mt-4 min-h-[200px] rounded-xl border border-dark/10 bg-cream p-4" dangerouslySetInnerHTML={{ __html: renderMarkdown(description) || '<p>Nothing to preview yet.</p>' }} />
              ) : (
                <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={10} className="mt-4 w-full rounded-xl border border-dark/10 bg-cream px-4 py-3 font-mono text-sm outline-none transition-colors focus:border-teal" placeholder={'Write the event description using markdown:\n\n## A heading\nNormal text with **bold** and *italic*.\n- A bullet point'} />
              )}
            </div>

            <div className="rounded-[20px] border border-dark/10 bg-white p-5">
              <h2 className="font-display text-lg font-extrabold tracking-[-0.03em]">After the event</h2>
              <p className="mt-1 text-sm text-muted">Shown on the event page once the start time passes.</p>
              <textarea value={recap} onChange={(event) => setRecap(event.target.value)} rows={6} className="mt-4 w-full rounded-xl border border-dark/10 bg-cream px-4 py-3 font-mono text-sm outline-none transition-colors focus:border-teal" placeholder="Recap in markdown — what happened, key takeaways, thank-yous…" />
              <div className="mt-4">
                <span className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-muted">Gallery photos</span>
                <input ref={galleryInputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(event) => { handleGalleryFiles(event.target.files ?? undefined); event.target.value = ''; }} />
                <button type="button" onClick={() => galleryInputRef.current?.click()} disabled={galleryUploading} className="mt-2 inline-flex items-center gap-2 rounded-full border border-dark/15 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.12em] transition-colors hover:border-teal hover:text-teal disabled:opacity-60">
                  {galleryUploading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />} Add photos
                </button>
                {gallery.length > 0 && (
                  <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
                    {gallery.map((src) => (
                      <div key={src} className="group relative overflow-hidden rounded-xl">
                        <img src={src} alt="Event gallery photo" className="aspect-square w-full object-cover" />
                        <button type="button" aria-label="Remove photo" onClick={() => setGallery((current) => current.filter((item) => item !== src))} className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-[#9d342c] opacity-0 transition-opacity group-hover:opacity-100"><X size={13} /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <div className="rounded-[20px] border border-dark/10 bg-white p-5">
              <h2 className="font-display text-lg font-extrabold tracking-[-0.03em]">Cover image</h2>
              <input ref={coverInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => handleCoverFile(event.target.files?.[0])} />
              {coverImage ? (
                <div className="group relative mt-4 overflow-hidden rounded-xl">
                  <img src={coverImage} alt="Cover preview" className="aspect-[16/7] w-full object-cover" />
                  <button type="button" aria-label="Remove cover" onClick={() => setCoverImage('')} className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#9d342c]"><Trash2 size={14} /></button>
                </div>
              ) : (
                <button type="button" onClick={() => coverInputRef.current?.click()} disabled={coverUploading} className="mt-4 flex aspect-[16/7] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-dark/20 text-muted transition-colors hover:border-teal hover:text-teal disabled:opacity-60">
                  {coverUploading ? <Loader2 size={18} className="animate-spin" /> : <ImagePlus size={18} />}
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.12em]">{coverUploading ? 'Uploading…' : 'Upload cover'}</span>
                </button>
              )}
            </div>

            <div className="rounded-[20px] border border-dark/10 bg-white p-5">
              <h2 className="font-display text-lg font-extrabold tracking-[-0.03em]">Registration</h2>
              <div className="mt-4 space-y-4">
                <label className="field"><span>Price label</span><input value={priceLabel} onChange={(event) => setPriceLabel(event.target.value)} placeholder="Free" /></label>
                <label className="field"><span>Capacity (empty = unlimited)</span><input type="number" min={1} value={capacity} onChange={(event) => setCapacity(event.target.value)} placeholder="e.g. 40" /></label>
                <label className="flex items-center gap-3 text-sm font-bold">
                  <input type="checkbox" checked={rsvpEnabled} onChange={(event) => setRsvpEnabled(event.target.checked)} className="h-4 w-4 accent-[#1E5552]" />
                  Use the built-in RSVP form
                </label>
                {!rsvpEnabled && (
                  <label className="field"><span>External registration link</span><input value={externalUrl} onChange={(event) => setExternalUrl(event.target.value)} placeholder="https://…" /></label>
                )}
              </div>
            </div>

            <div className="sticky top-4 space-y-3 rounded-[20px] border border-dark/10 bg-white p-5">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-muted">
                Status: {status === 'published' ? 'Published' : status === 'cancelled' ? 'Cancelled' : 'Draft'} {saveState === 'saved' ? '· Saved' : saveState === 'error' ? '· Not saved' : ''}
              </p>
              <button type="button" onClick={publish} disabled={saveState === 'saving'} className="w-full rounded-full bg-accent px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-dark shadow-[0_12px_30px_rgba(61,220,132,0.25)] transition-all hover:-translate-y-0.5 hover:bg-teal hover:text-white disabled:opacity-60">
                {saveState === 'saving' ? 'Saving…' : 'Publish'}
              </button>
              <button type="button" onClick={saveDraft} disabled={saveState === 'saving'} className="w-full rounded-full border border-dark/15 px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] transition-colors hover:border-teal hover:text-teal disabled:opacity-60">Save as draft</button>
              {!isNew && status !== 'cancelled' && (
                <button type="button" onClick={cancelEvent} disabled={saveState === 'saving'} className="w-full rounded-full border border-[#9d342c]/30 px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] text-[#9d342c] transition-colors hover:bg-[#fce8e6] disabled:opacity-60">Cancel event</button>
              )}
              {!isNew && status === 'cancelled' && (
                <button type="button" onClick={publish} disabled={saveState === 'saving'} className="w-full rounded-full border border-dark/15 px-5 py-3 text-[11px] font-extrabold uppercase tracking-[0.13em] transition-colors hover:border-teal hover:text-teal">Re-publish</button>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

async function uploadEventImage(file: File): Promise<string> {
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id;
  if (!userId) throw new Error('Please sign in first.');

  const safeName = file.name
    .toLowerCase()
    .replace(/[^a-z0-9.\-_]/g, '-')
    .replace(/-+/g, '-')
    .slice(-60) || 'image.webp';
  const path = `${userId}/${Date.now()}-${safeName}`;

  const { error } = await supabase.storage
    .from('event-images')
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error('The image upload failed. Please try again.');

  const { data } = supabase.storage.from('event-images').getPublicUrl(path);
  return data.publicUrl;
}
