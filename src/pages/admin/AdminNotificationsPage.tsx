import { Megaphone } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button, EmptyState, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import { formatShortDateTime } from '../../utils';
import { NotificationsPage } from '../shared/NotificationsPage';

export function AdminNotificationsPage() {
  useDocumentTitle('Announcements & Notices');
  const { announcements, publishAnnouncement } = useAppState();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<'all' | 'students' | 'staff'>('all');
  const [error, setError] = useState('');

  const handlePublish = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const res = await publishAnnouncement({ title, message, audience });
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setTitle('');
    setMessage('');
  };

  return (
    <div className="space-y-8">
      <PageHeader
        kicker="Track A (R2) · Interactive frontend demo · FR-104"
        title="Announcements & notices"
        description="Broadcast canteen announcements to students and staff, and review incoming administrative alerts."
      />

      <ScopeNote track="track-b">
        Publishing an announcement saves it to PostgreSQL and delivers live in-app notifications to
        the chosen audience over WebSockets. External email and SMS gateways are not connected.
      </ScopeNote>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handlePublish}
          className="space-y-4 rounded-xl border border-line bg-surface p-5 shadow-card lg:col-span-5 lg:self-start"
        >
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-brand" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-ink">Publish announcement</h2>
          </div>
          <div>
            <label htmlFor="ann-title" className="block text-xs font-medium text-ink">
              Headline
            </label>
            <input
              id="ann-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Extended lunch hours during exam week"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="ann-audience" className="block text-xs font-medium text-ink">
              Audience
            </label>
            <select
              id="ann-audience"
              value={audience}
              onChange={(e) => setAudience(e.target.value as 'all' | 'students' | 'staff')}
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            >
              <option value="all">Everyone (students &amp; staff)</option>
              <option value="students">Students only</option>
              <option value="staff">Canteen staff only</option>
            </select>
          </div>
          <div>
            <label htmlFor="ann-msg" className="block text-xs font-medium text-ink">
              Message
            </label>
            <textarea
              id="ann-msg"
              rows={3}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share timing updates, special counters, or closure notices."
              className="mt-1.5 w-full rounded-lg border border-line bg-canvas p-2.5 text-sm text-ink"
            />
          </div>
          {error && <p className="text-xs font-medium text-danger">{error}</p>}
          <Button type="submit" className="w-full">
            Publish notice
          </Button>
        </form>

        <section className="space-y-3 lg:col-span-7">
          <h2 className="font-display text-base font-semibold text-ink">
            Published announcements ({announcements.length})
          </h2>
          {announcements.length === 0 ? (
            <EmptyState
              title="No announcements published"
              description="Notices you publish will appear here and in recipients' notification feeds."
            />
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface shadow-card">
              {announcements.map((a) => (
                <li key={a.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-display text-sm font-semibold text-ink">{a.title}</p>
                    <span className="text-xs text-ink-muted capitalize">
                      {a.audience} · {formatShortDateTime(a.publishedAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-ink-secondary">{a.message}</p>
                  <p className="mt-1 text-xs text-ink-muted">Published by {a.publishedBy}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="border-t border-line pt-6">
        <NotificationsPage role="admin" embedded />
      </section>
    </div>
  );
}
