import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, Download, Loader2, LogOut, Mail, Search, Trash2, XCircle } from 'lucide-react';
import { BlogLogo } from '@/pages/BlogLayout';
import { supabase } from '@/lib/supabase';
import { K2_TOOLS } from '@/lib/tools';
import AdminNav from '@/pages/admin/AdminNav';

type LeadStatus = 'new' | 'contacted' | 'client' | 'closed';

type ReportLead = {
  id: string;
  created_at: string;
  tool: string;
  first_name: string;
  full_name: string | null;
  email: string;
  province: string | null;
  tax_year: number | null;
  summary: string | null;
  newsletter_opt_in: boolean;
  client_email_sent: boolean;
  owner_email_sent: boolean;
  email_error: string | null;
  status: LeadStatus;
  notes: string | null;
};

const STATUS_LABELS: Record<LeadStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  client: 'Became a client',
  closed: 'Closed',
};
const STATUS_STYLES: Record<LeadStatus, string> = {
  new: 'bg-accent/20 text-[#17724a]',
  contacted: 'bg-light-teal text-teal',
  client: 'bg-dark text-white',
  closed: 'bg-dark/5 text-muted',
};

function leadName(lead: { full_name: string | null; first_name: string }): string {
  return lead.full_name || lead.first_name;
}

function toolName(slug: string): string {
  return K2_TOOLS.find((tool) => tool.slug === slug)?.shortTitle ?? slug;
}

function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

function csvCell(value: unknown): string {
  const text = value == null ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export default function AdminLeadsPage() {
  const [leads, setLeads] = useState<ReportLead[] | null>(null);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<LeadStatus | 'all'>('all');
  const [toolFilter, setToolFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ReportLead | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Leads — K2 Financials';
    supabase
      .from('report_leads')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (fetchError) {
          setError('Could not load leads.');
          setLeads([]);
          return;
        }
        setLeads((data ?? []) as ReportLead[]);
      });
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (leads ?? []).filter((lead) => {
      if (statusFilter !== 'all' && lead.status !== statusFilter) return false;
      if (toolFilter !== 'all' && lead.tool !== toolFilter) return false;
      if (q && !`${leadName(lead)} ${lead.email}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [leads, statusFilter, toolFilter, query]);

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: leads?.length ?? 0 };
    for (const lead of leads ?? []) result[lead.status] = (result[lead.status] ?? 0) + 1;
    return result;
  }, [leads]);

  const updateLead = async (lead: ReportLead, changes: Partial<Pick<ReportLead, 'status' | 'notes'>>) => {
    setSavingId(lead.id);
    const { error: updateError } = await supabase.from('report_leads').update(changes).eq('id', lead.id);
    setSavingId(null);
    if (updateError) {
      setError('Could not save the change. Please try again.');
      return;
    }
    setLeads((current) => (current ?? []).map((item) => (item.id === lead.id ? { ...item, ...changes } : item)));
  };

  const deleteLead = async (lead: ReportLead) => {
    const { error: deleteError } = await supabase.from('report_leads').delete().eq('id', lead.id);
    setPendingDelete(null);
    if (deleteError) {
      setError('Could not delete the lead.');
      return;
    }
    setLeads((current) => (current ?? []).filter((item) => item.id !== lead.id));
  };

  const exportCsv = () => {
    const header = ['Date', 'Name', 'Email', 'Calculator', 'Province', 'Tax year', 'Status', 'Newsletter', 'Notes', 'Summary'];
    const rows = visible.map((lead) => [
      formatWhen(lead.created_at),
      leadName(lead),
      lead.email,
      toolName(lead.tool),
      lead.province,
      lead.tax_year,
      STATUS_LABELS[lead.status],
      lead.newsletter_opt_in ? 'Yes' : 'No',
      lead.notes,
      lead.summary,
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `k2-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    window.location.href = '/admin';
  };

  return (
    <div className="min-h-screen bg-cream text-dark">
      <header className="border-b border-dark/10 bg-white">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-3 px-5 py-4 lg:px-8">
          <BlogLogo />
          <AdminNav active="leads" />
          <button type="button" onClick={signOut} className="inline-flex items-center gap-2 rounded-full border border-dark/15 px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.13em] text-dark transition-colors hover:border-teal hover:text-teal">
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1100px] px-5 py-10 lg:px-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-[-0.04em]">Leads</h1>
            <p className="mt-2 text-sm text-muted">People who emailed themselves a calculator report. Each one also arrived in your inbox with their PDF.</p>
          </div>
          <button type="button" onClick={exportCsv} disabled={!visible.length} className="inline-flex items-center gap-2 self-start rounded-full border border-dark/15 bg-white px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-[0.13em] text-dark transition-colors hover:border-teal hover:text-teal disabled:opacity-40">
            <Download size={14} /> Export CSV
          </button>
        </div>

        <div className="mt-8 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {(['all', 'new', 'contacted', 'client', 'closed'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-full px-4 py-2 text-[11px] font-extrabold uppercase tracking-[0.12em] transition-colors ${statusFilter === key ? 'bg-dark text-white' : 'border border-dark/10 bg-white text-dark hover:border-teal'}`}
              >
                {key === 'all' ? 'All' : STATUS_LABELS[key]} <span className="opacity-60">{counts[key] ?? 0}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="lead-tool">Calculator</label>
            <select id="lead-tool" value={toolFilter} onChange={(event) => setToolFilter(event.target.value)} className="rounded-full border border-dark/10 bg-white px-4 py-2.5 text-sm">
              <option value="all">All calculators</option>
              {K2_TOOLS.map((tool) => <option key={tool.slug} value={tool.slug}>{tool.shortTitle}</option>)}
            </select>
            <label className="relative">
              <span className="sr-only">Search leads</span>
              <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or email" className="w-full rounded-full border border-dark/10 bg-white py-2.5 pl-10 pr-4 text-sm sm:w-60" />
            </label>
          </div>
        </div>

        {error && <p className="mt-6 rounded-xl bg-[#fce8e6] px-4 py-3 text-sm font-bold text-[#9d342c]">{error}</p>}

        <div className="mt-6 space-y-3">
          {leads === null && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 size={16} className="animate-spin" /> Loading leads…</p>}
          {leads !== null && visible.length === 0 && (
            <div className="rounded-[20px] border border-dashed border-dark/15 bg-white px-6 py-12 text-center text-sm text-muted">
              {leads.length === 0 ? 'No leads yet. When someone emails themselves a calculator report, they will show up here.' : 'No leads match these filters.'}
            </div>
          )}
          {visible.map((lead) => {
            const open = expanded === lead.id;
            const delivered = lead.client_email_sent && lead.owner_email_sent;
            return (
              <article key={lead.id} className="rounded-[20px] border border-dark/10 bg-white shadow-[0_10px_30px_rgba(15,47,45,0.05)]">
                <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center">
                  <button type="button" onClick={() => setExpanded(open ? null : lead.id)} className="flex min-w-0 flex-1 items-start gap-3 text-left" aria-expanded={open}>
                    <ChevronDown size={18} className={`mt-1 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
                    <span className="min-w-0">
                      <span className="block truncate font-display text-base font-extrabold">{leadName(lead)} <span className="font-normal text-muted">· {lead.email}</span></span>
                      <span className="mt-1 block text-xs text-muted">
                        {toolName(lead.tool)}
                        {lead.province ? ` · ${lead.province}` : ''}
                        {lead.tax_year ? ` · ${lead.tax_year}` : ''} · {formatWhen(lead.created_at)}
                        {lead.newsletter_opt_in ? ' · Newsletter ✓' : ''}
                      </span>
                    </span>
                  </button>
                  <div className="flex flex-wrap items-center gap-2 pl-7 md:pl-0">
                    <span title={delivered ? 'Report emailed to the client and to you' : lead.email_error ?? 'Email not sent'} className={`inline-flex items-center gap-1 text-xs font-bold ${delivered ? 'text-[#17724a]' : 'text-[#9d342c]'}`}>
                      {delivered ? <CheckCircle2 size={15} /> : <XCircle size={15} />} {delivered ? 'Sent' : 'Not sent'}
                    </span>
                    <label className="sr-only" htmlFor={`status-${lead.id}`}>Status</label>
                    <select
                      id={`status-${lead.id}`}
                      value={lead.status}
                      onChange={(event) => updateLead(lead, { status: event.target.value as LeadStatus })}
                      className={`rounded-full border-0 px-3 py-1.5 text-xs font-extrabold ${STATUS_STYLES[lead.status]}`}
                    >
                      {(Object.keys(STATUS_LABELS) as LeadStatus[]).map((key) => <option key={key} value={key}>{STATUS_LABELS[key]}</option>)}
                    </select>
                    <a href={`mailto:${lead.email}?subject=${encodeURIComponent(`Your ${toolName(lead.tool)} report`)}&body=${encodeURIComponent(`Hi ${lead.first_name},\n\n`)}`} className="inline-flex items-center gap-1.5 rounded-full bg-teal px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-dark">
                      <Mail size={13} /> Reply
                    </a>
                    <button type="button" aria-label={`Delete lead ${leadName(lead)}`} onClick={() => setPendingDelete(lead)} className="rounded-full p-2 text-muted transition-colors hover:bg-[#fce8e6] hover:text-[#9d342c]">
                      <Trash2 size={15} />
                    </button>
                    {savingId === lead.id && <Loader2 size={14} className="animate-spin text-muted" />}
                  </div>
                </div>
                {open && (
                  <div className="grid gap-5 border-t border-dark/10 p-5 md:grid-cols-2">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Their numbers</span>
                      <pre className="mt-2 whitespace-pre-wrap rounded-xl bg-cream p-4 font-sans text-[13px] leading-6 text-dark">{lead.summary || 'No summary recorded.'}</pre>
                      {!delivered && lead.email_error && <p className="mt-3 text-xs text-[#9d342c]">Email problem: {lead.email_error}</p>}
                    </div>
                    <div>
                      <label htmlFor={`notes-${lead.id}`} className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-muted">Notes</label>
                      <textarea
                        id={`notes-${lead.id}`}
                        defaultValue={lead.notes ?? ''}
                        maxLength={4000}
                        rows={7}
                        placeholder="Call notes, next steps…"
                        onBlur={(event) => {
                          const value = event.target.value.trim();
                          if (value !== (lead.notes ?? '')) updateLead(lead, { notes: value || null });
                        }}
                        className="mt-2 w-full rounded-xl border border-dark/10 p-3 text-sm"
                      />
                      <p className="mt-1 text-xs text-muted">Saved automatically when you click away.</p>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </main>

      {pendingDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark/60 p-5" role="dialog" aria-modal="true" aria-labelledby="delete-lead-title">
          <div className="w-full max-w-sm rounded-[20px] bg-white p-6">
            <h2 id="delete-lead-title" className="font-display text-lg font-extrabold">Delete this lead?</h2>
            <p className="mt-2 text-sm text-muted">{leadName(pendingDelete)} ({pendingDelete.email}) will be removed permanently. The email in your inbox is not affected.</p>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setPendingDelete(null)} className="rounded-full border border-dark/15 px-4 py-2 text-sm font-bold">Cancel</button>
              <button type="button" onClick={() => deleteLead(pendingDelete)} className="rounded-full bg-[#9d342c] px-4 py-2 text-sm font-bold text-white">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
