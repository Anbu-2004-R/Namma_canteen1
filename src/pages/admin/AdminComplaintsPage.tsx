import { useMemo, useState, type FormEvent } from 'react';
import { Button, EmptyState, Modal, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { Complaint, ComplaintCategory, ComplaintPriority, ComplaintStatus } from '../../types';
import { cn, formatShortDateTime } from '../../utils';

export function AdminComplaintsPage() {
  useDocumentTitle('Complaints');
  const { complaints, stalls, updateComplaint } = useAppState();

  const [statusFilter, setStatusFilter] = useState<'all' | ComplaintStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | ComplaintPriority>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ComplaintCategory>('all');

  const [editing, setEditing] = useState<Complaint | null>(null);
  const [status, setStatus] = useState<ComplaintStatus>('open');
  const [priority, setPriority] = useState<ComplaintPriority>('medium');
  const [assignee, setAssignee] = useState('');
  const [resolution, setResolution] = useState('');
  const [internalNote, setInternalNote] = useState('');

  const filtered = useMemo(
    () =>
      complaints
        .filter((c) => {
          if (statusFilter !== 'all' && c.status !== statusFilter) return false;
          if (priorityFilter !== 'all' && c.priority !== priorityFilter) return false;
          if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
          return true;
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [categoryFilter, complaints, priorityFilter, statusFilter],
  );

  const openManage = (ticket: Complaint) => {
    setEditing(ticket);
    setStatus(ticket.status);
    setPriority(ticket.priority);
    setAssignee(ticket.assigneeName ?? '');
    setResolution(ticket.resolution ?? '');
    setInternalNote(ticket.internalNote ?? '');
  };

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    updateComplaint(editing.id, {
      status,
      priority,
      assigneeName: assignee.trim() || undefined,
      resolution: resolution.trim() || undefined,
      internalNote: internalNote.trim() || undefined,
    });
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track A (R2) · Interactive frontend demo · FR-102, FR-103"
        title="Complaints"
        description="Triage student complaint tickets, assign owners, publish resolutions, and record private internal notes."
      />

      <ScopeNote track="track-a">
        Status updates and resolution text are sent to the student&apos;s Notifications feed.
        Internal notes are stored solely for admin/staff review and are never shown on the student
        support page.
      </ScopeNote>

      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ComplaintStatus)}
          className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
        >
          <option value="all">All statuses ({complaints.length})</option>
          <option value="open">Open</option>
          <option value="assigned">Assigned</option>
          <option value="in_progress">In progress</option>
          <option value="resolved">Resolved</option>
          <option value="closed">Closed</option>
        </select>
        <select
          aria-label="Filter by priority"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | ComplaintPriority)}
          className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
        >
          <option value="all">All priorities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | ComplaintCategory)}
          className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
        >
          <option value="all">All categories</option>
          <option value="food_quality">Food quality</option>
          <option value="hygiene">Hygiene</option>
          <option value="service">Service</option>
          <option value="wrong_item">Wrong item</option>
          <option value="payment">Payment</option>
          <option value="other">Other</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No complaint tickets match"
          description="Student complaints submitted from the Support page will appear here."
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((ticket) => {
            const stall = ticket.stallId ? stalls.find((s) => s.id === ticket.stallId) : undefined;
            return (
              <article
                key={ticket.id}
                className="rounded-xl border border-line bg-surface p-5 shadow-card"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs text-ink-muted">
                      <span className="font-mono font-semibold text-ink">{ticket.id.toUpperCase()}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="capitalize">{ticket.category.replace('_', ' ')}</span>
                      <span aria-hidden="true"> · </span>
                      <span
                        className={cn(
                          'font-medium capitalize',
                          ticket.priority === 'high' && 'text-danger',
                          ticket.priority === 'medium' && 'text-warning',
                          ticket.priority === 'low' && 'text-ink-secondary',
                        )}
                      >
                        {ticket.priority} priority
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span
                        className={cn(
                          'font-medium capitalize',
                          (ticket.status === 'resolved' || ticket.status === 'closed')
                            ? 'text-success'
                            : 'text-action',
                        )}
                      >
                        {ticket.status.replace('_', ' ')}
                      </span>
                    </p>
                    <p className="mt-1.5 text-sm text-ink">{ticket.description}</p>
                    <p className="mt-1.5 text-xs text-ink-secondary">
                      {ticket.studentName}
                      {ticket.tokenSnapshot ? ` · Order ${ticket.tokenSnapshot}` : ''}
                      {stall ? ` · ${stall.name}` : ''}
                      {ticket.assigneeName ? ` · Assigned to ${ticket.assigneeName}` : ''}
                      {' · '}
                      <span className="font-mono text-ink-muted tabular-nums">
                        {formatShortDateTime(ticket.createdAt)}
                      </span>
                    </p>
                    {ticket.resolution && (
                      <p className="mt-2.5 text-xs text-success">
                        <span className="font-semibold">Student-visible resolution:</span>{' '}
                        {ticket.resolution}
                      </p>
                    )}
                    {ticket.internalNote && (
                      <p className="mt-1.5 text-xs text-ink-muted">
                        <span className="font-semibold text-ink-secondary">
                          Internal note (hidden from students):
                        </span>{' '}
                        {ticket.internalNote}
                      </p>
                    )}
                  </div>
                  <Button variant="outline" size="sm" onClick={() => openManage(ticket)}>
                    Update ticket
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Manage ticket ${editing.id.toUpperCase()}` : 'Manage ticket'}
        description={editing ? `Submitted by ${editing.studentName}` : undefined}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cmp-status" className="block text-xs font-medium text-ink">
                Status
              </label>
              <select
                id="cmp-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ComplaintStatus)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              >
                <option value="open">Open</option>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In progress</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div>
              <label htmlFor="cmp-priority" className="block text-xs font-medium text-ink">
                Priority
              </label>
              <select
                id="cmp-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="cmp-assignee" className="block text-xs font-medium text-ink">
              Assignee name
            </label>
            <input
              id="cmp-assignee"
              type="text"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              placeholder="e.g. Meenakshi (Admin)"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="cmp-resolution" className="block text-xs font-medium text-ink">
              Resolution (visible to student)
            </label>
            <textarea
              id="cmp-resolution"
              rows={2}
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              placeholder="Describe the action taken or refund issued."
              className="mt-1.5 w-full rounded-lg border border-line bg-canvas p-2.5 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="cmp-internal" className="block text-xs font-medium text-ink">
              Internal note (hidden from students)
            </label>
            <textarea
              id="cmp-internal"
              rows={2}
              value={internalNote}
              onChange={(e) => setInternalNote(e.target.value)}
              placeholder="Staff-only escalation or kitchen follow-up note."
              className="mt-1.5 w-full rounded-lg border border-line bg-canvas p-2.5 text-sm text-ink"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit">Save ticket</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
