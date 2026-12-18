import { Plus, Search } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, EmptyState, Modal, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { AccountStatus, Student } from '../../types';
import { cn, formatCurrency } from '../../utils';

export function AdminUsersPage({ mode }: { mode: 'students' | 'staff' }) {
  useDocumentTitle(mode === 'students' ? 'Student Management' : 'Staff Management');
  const {
    addStaffMember,
    adjustWallet,
    assignStaffStall,
    isLunchCheckInValid,
    orders,
    staff,
    stalls,
    students,
    toggleUserStatus,
    wallets,
  } = useAppState();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');

  // Wallet adjustment modal
  const [walletTarget, setWalletTarget] = useState<Student | null>(null);
  const [walletDelta, setWalletDelta] = useState('50');
  const [walletReason, setWalletReason] = useState('');
  const [walletError, setWalletError] = useState('');

  // Add staff modal
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffStallIds, setStaffStallIds] = useState<string[]>([]);
  const [staffError, setStaffError] = useState('');

  const filteredStudents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q)
      );
    });
  }, [query, statusFilter, students]);

  const filteredStaff = useMemo(() => {
    const q = query.trim().toLowerCase();
    return staff.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
    });
  }, [query, staff, statusFilter]);

  const handleAdjustWallet = async (event: FormEvent) => {
    event.preventDefault();
    if (!walletTarget) return;
    setWalletError('');
    const num = Number(walletDelta);
    if (!Number.isFinite(num) || num === 0) {
      setWalletError('Enter a non-zero INR adjustment (negative to debit).');
      return;
    }
    const res = await adjustWallet(walletTarget.id, num, walletReason);
    if (!res.ok) {
      setWalletError(res.message);
      return;
    }
    setWalletTarget(null);
    setWalletReason('');
  };

  const handleAddStaff = async (event: FormEvent) => {
    event.preventDefault();
    setStaffError('');
    const res = await addStaffMember({
      name: staffName,
      email: staffEmail,
      assignedStallIds: staffStallIds,
    });
    if (!res.ok) {
      setStaffError(res.message);
      return;
    }
    setAddStaffOpen(false);
    setStaffName('');
    setStaffEmail('');
    setStaffStallIds([]);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track A (R1) · Interactive frontend demo · FR-05, FR-10, FR-54"
        title={mode === 'students' ? 'Student management' : 'Staff management'}
        description={
          mode === 'students'
            ? 'Review student profiles, simulated campus ID card status, and issue audited manual wallet adjustments.'
            : 'Create staff accounts, assign stalls, and manage account access.'
        }
        actions={
          mode === 'staff' ? (
            <>
              <Link
                to="/admin/permissions"
                className="inline-flex min-h-10 items-center rounded-lg border border-line bg-surface px-3.5 text-xs font-medium text-ink hover:bg-surface-subtle whitespace-nowrap"
              >
                Permissions matrix
              </Link>
              <Button
                onClick={() => {
                  setStaffError('');
                  setAddStaffOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add staff</span>
              </Button>
            </>
          ) : undefined
        }
      />

      <ScopeNote track="track-b">
        User records and wallet balances are persisted in PostgreSQL. Every manual wallet adjustment
        and status change is validated server-side and recorded in the append-only Audit Log.
      </ScopeNote>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={mode === 'students' ? 'Search name, email, or roll...' : 'Search staff...'}
            aria-label={mode === 'students' ? 'Search students' : 'Search staff'}
            className="min-h-9 w-full rounded-lg border border-line bg-surface pr-3 pl-9 text-sm text-ink"
          />
        </div>
        <select
          aria-label="Filter by account status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | AccountStatus)}
          className="min-h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
      </div>

      {mode === 'students' ? (
        filteredStudents.length === 0 ? (
          <EmptyState title="No matching students" description="Try adjusting your search or filter." />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Demo wallet</th>
                  <th className="px-4 py-3">Campus ID card</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filteredStudents.map((stu) => {
                  const balance = wallets[stu.id]?.balance ?? 0;
                  const orderCount = orders.filter((o) => o.studentId === stu.id).length;
                  const checkedIn = isLunchCheckInValid(stu);
                  return (
                    <tr key={stu.id} className="hover:bg-canvas/60">
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{stu.name}</p>
                        <p className="text-xs text-ink-muted">
                          {stu.rollNumber} · {stu.department} · {stu.email}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs capitalize">
                        <span className={stu.status === 'active' ? 'text-success font-medium' : 'text-danger font-medium'}>
                          {stu.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                        {formatCurrency(balance)}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-secondary">
                        <span className="font-mono text-ink">{stu.idCard.cardUid}</span>
                        <span className="block text-ink-muted">
                          {stu.idCard.isFrozen
                            ? 'Frozen'
                            : checkedIn
                              ? 'Active · Checked in'
                              : 'Active · No lunch tap-in'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{orderCount}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setWalletTarget(stu);
                              setWalletDelta('50');
                              setWalletReason('');
                              setWalletError('');
                            }}
                          >
                            Adjust wallet
                          </Button>
                          <Button
                            variant={stu.status === 'active' ? 'ghost' : 'success'}
                            size="sm"
                            onClick={() => toggleUserStatus('student', stu.id)}
                          >
                            {stu.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : filteredStaff.length === 0 ? (
        <EmptyState title="No matching staff" description="Add a staff member or adjust your filter." />
      ) : (
        <div className="space-y-4">
          {filteredStaff.map((member) => (
            <article
              key={member.id}
              className="rounded-xl border border-line bg-surface p-5 shadow-card"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="font-display text-base font-semibold text-ink">{member.name}</h2>
                    <span
                      className={cn(
                        'text-xs font-medium capitalize',
                        member.status === 'active' ? 'text-success' : 'text-danger',
                      )}
                    >
                      {member.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {member.email} · {member.permissions.length} permission(s) granted
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    to="/admin/permissions"
                    className="inline-flex min-h-9 items-center rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink hover:bg-surface-subtle"
                  >
                    Edit permissions
                  </Link>
                  <Button
                    variant={member.status === 'active' ? 'outline' : 'success'}
                    size="sm"
                    onClick={() => toggleUserStatus('staff', member.id)}
                  >
                    {member.status === 'active' ? 'Suspend' : 'Reactivate'}
                  </Button>
                </div>
              </div>
              <div className="mt-4 border-t border-line pt-3">
                <p className="text-xs font-medium text-ink-secondary">Assigned stalls</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {stalls.map((stall) => {
                    const assigned = member.assignedStallIds.includes(stall.id);
                    return (
                      <button
                        key={stall.id}
                        type="button"
                        onClick={() => assignStaffStall(member.id, stall.id)}
                        className={cn(
                          'min-h-8 rounded-lg border px-2.5 text-xs font-medium cursor-pointer transition-colors',
                          assigned
                            ? 'border-action bg-action-soft text-action'
                            : 'border-line bg-canvas text-ink-muted hover:text-ink',
                        )}
                      >
                        {assigned ? `✓ ${stall.name}` : stall.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(walletTarget)}
        onClose={() => setWalletTarget(null)}
        title={walletTarget ? `Adjust wallet · ${walletTarget.name}` : 'Adjust wallet'}
        description={
          walletTarget
            ? `Current balance: ${formatCurrency(wallets[walletTarget.id]?.balance ?? 0)}. A reason is mandatory (FR-54).`
            : undefined
        }
        size="sm"
      >
        <form onSubmit={handleAdjustWallet} className="space-y-4">
          <div>
            <label htmlFor="wal-delta" className="block text-xs font-medium text-ink">
              Amount delta in ₹ (use minus to debit)
            </label>
            <input
              id="wal-delta"
              type="number"
              step="1"
              required
              value={walletDelta}
              onChange={(e) => setWalletDelta(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 font-mono text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="wal-reason" className="block text-xs font-medium text-ink">
              Reason (mandatory)
            </label>
            <input
              id="wal-reason"
              type="text"
              required
              value={walletReason}
              onChange={(e) => setWalletReason(e.target.value)}
              placeholder="e.g. Goodwill refund for complaint #2"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
          {walletError && <p className="text-xs font-medium text-danger">{walletError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setWalletTarget(null)}>
              Cancel
            </Button>
            <Button type="submit">Record adjustment</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={addStaffOpen}
        onClose={() => setAddStaffOpen(false)}
        title="Add staff member"
        description="Creates a demo staff account with default operational permissions."
        size="sm"
      >
        <form onSubmit={handleAddStaff} className="space-y-4">
          <div>
            <label htmlFor="sf-name" className="block text-xs font-medium text-ink">
              Full name
            </label>
            <input
              id="sf-name"
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label htmlFor="sf-email" className="block text-xs font-medium text-ink">
              Campus email
            </label>
            <input
              id="sf-email"
              type="email"
              required
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="name@campus.edu"
              className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
            />
          </div>
          <div>
            <p className="text-xs font-medium text-ink">Initial stall assignments</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {stalls.map((s) => {
                const picked = staffStallIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() =>
                      setStaffStallIds((prev) =>
                        prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id],
                      )
                    }
                    className={cn(
                      'min-h-8 rounded-lg border px-2.5 text-xs cursor-pointer',
                      picked
                        ? 'border-charcoal bg-charcoal text-white'
                        : 'border-line bg-surface text-ink-secondary',
                    )}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          </div>
          {staffError && <p className="text-xs font-medium text-danger">{staffError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAddStaffOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Add staff member</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
