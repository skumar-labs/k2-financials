import { Link } from 'react-router-dom';

// Section links shared by the admin pages.
export default function AdminNav({ active }: { active: 'blog' | 'events' | 'leads' }) {
  const item = (key: typeof active, to: string, label: string) => (
    <Link
      to={to}
      className={`rounded-full px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-[0.13em] transition-colors ${active === key ? 'bg-dark text-white' : 'text-dark hover:text-teal'}`}
    >
      {label}
    </Link>
  );
  return (
    <nav className="flex items-center gap-1" aria-label="Admin sections">
      {item('blog', '/admin/posts', 'Blog')}
      {item('events', '/admin/events', 'Events')}
      {item('leads', '/admin/leads', 'Leads')}
    </nav>
  );
}
