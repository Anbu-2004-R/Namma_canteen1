import { Lock } from 'lucide-react';
import { useState } from 'react';
import { Button, PageHeader, ScopeNote } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import { ALL_PERMISSION_CODES } from '../../types';
import { cn } from '../../utils';

export function AdminPermissionsPage() {
  useDocumentTitle('Permissions Matrix');
  const { staff, toggleStaffPermission } = useAppState();
  const [selectedId, setSelectedId] = useState(() => staff[0]?.id ?? '');

  const selected = staff.find((s) => s.id === selectedId) ?? staff[0] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track A (R1) · Interactive frontend demo · FR-98"
        title="Permissions matrix"
        description="Configure all 18 Blueprint permission codes individually per canteen staff account."
      />

      <ScopeNote track="track-a">
        Permissions are demonstrated in frontend state and every toggle is appended to the Audit
        Log. Administrator accounts permanently retain AUDIT_VIEW and USER_MANAGE and cannot have
        them revoked.
      </ScopeNote>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {staff.map((member) => (
            <button
              key={member.id}
              type="button"
              onClick={() => setSelectedId(member.id)}
              className={cn(
                'min-h-9 rounded-lg border px-3.5 text-xs font-medium cursor-pointer',
                selected?.id === member.id
                  ? 'border-charcoal bg-charcoal text-white'
                  : 'border-line bg-surface text-ink-secondary hover:text-ink',
              )}
            >
              {member.name} ({member.permissions.length}/{ALL_PERMISSION_CODES.length})
            </button>
          ))}
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Admin role: all 18 locked on</span>
        </p>
      </div>

      {selected && (
        <div className="overflow-x-auto rounded-xl border border-line bg-surface shadow-card">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead className="border-b border-line bg-surface-subtle text-xs font-medium text-ink-secondary">
              <tr>
                <th className="px-4 py-3">Permission code</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Release</th>
                <th className="px-4 py-3">Staff default</th>
                <th className="px-4 py-3 text-right">{selected.name}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {ALL_PERMISSION_CODES.map((perm) => {
                const granted = selected.permissions.includes(perm.code);
                return (
                  <tr key={perm.code} className="hover:bg-canvas/60">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">
                      {perm.code}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-secondary">{perm.label}</td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-muted">{perm.release}</td>
                    <td className="px-4 py-3 text-xs text-ink-muted">
                      {perm.defaultStaff ? 'Granted' : 'Off'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant={granted ? 'success' : 'outline'}
                        aria-pressed={granted}
                        onClick={() => toggleStaffPermission(selected.id, perm.code)}
                      >
                        {granted ? 'Enabled' : 'Disabled'}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
