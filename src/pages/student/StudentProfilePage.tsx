import { LogOut } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, PageHeader } from '../../components';
import { useDocumentTitle } from '../../hooks';
import { useAppState } from '../../state';
import type { DietaryTag, StudentPreferences } from '../../types';
import { cn } from '../../utils';

const DIETARY_TAGS: DietaryTag[] = ['vegetarian', 'vegan', 'halal', 'jain-friendly'];

export function StudentProfilePage() {
  useDocumentTitle('Profile');
  const navigate = useNavigate();
  const { activeStudent, allowDemoAuth, loginAsRole, logout, sandboxAccounts, updateStudentProfile } = useAppState();
  const demoStudents = sandboxAccounts.filter((a) => a.role === 'student');

  const [name, setName] = useState(activeStudent?.name ?? '');
  const [department, setDepartment] = useState(activeStudent?.department ?? '');
  const [dietary, setDietary] = useState<DietaryTag[]>(activeStudent?.dietaryPreferences ?? []);
  const [prefs, setPrefs] = useState<StudentPreferences>(
    activeStudent?.preferences ?? {
      spiceLevel: 'medium',
      defaultPaymentMethod: 'wallet',
      notifyOrderUpdates: true,
      notifyAnnouncements: true,
      notifyPromos: false,
    },
  );

  useEffect(() => {
    if (!activeStudent) return;
    setName(activeStudent.name);
    setDepartment(activeStudent.department);
    setDietary(activeStudent.dietaryPreferences);
    setPrefs(activeStudent.preferences);
  }, [activeStudent]);

  if (!activeStudent) return null;

  const toggleDiet = (tag: DietaryTag) => {
    setDietary((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    await updateStudentProfile({ name, department, dietaryPreferences: dietary, preferences: prefs });
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Track B · FR-H01, FR-H15 · FR-06"
        title="Student profile"
        description="Update your profile, dietary tags, order preferences, and alert settings."
        actions={
          <Button variant="outline" size="sm" onClick={handleSignOut}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign out</span>
          </Button>
        }
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSave}
          className="space-y-5 rounded-xl border border-line bg-surface p-6 shadow-card lg:col-span-8"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-medium text-ink">
                Full name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label htmlFor="prof-dept" className="block text-xs font-medium text-ink">
                Department
              </label>
              <input
                id="prof-dept"
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              />
            </div>
            <div>
              <p className="text-xs font-medium text-ink-muted">University email</p>
              <p className="mt-2 text-sm text-ink">{activeStudent.email}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-ink-muted">Roll number</p>
              <p className="mt-2 font-mono text-sm text-ink">{activeStudent.rollNumber}</p>
            </div>
          </div>

          <div className="border-t border-line pt-5">
            <p className="text-xs font-semibold text-ink">Dietary preferences</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {DIETARY_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleDiet(tag)}
                  className={cn(
                    'min-h-9 rounded-lg border px-3 text-xs font-medium capitalize cursor-pointer',
                    dietary.includes(tag)
                      ? 'border-success bg-success-soft text-success'
                      : 'border-line bg-canvas text-ink-secondary hover:text-ink',
                  )}
                >
                  {tag.replace('-', ' ')}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-line pt-5 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-spice" className="block text-xs font-medium text-ink">
                Preferred spice level
              </label>
              <select
                id="prof-spice"
                value={prefs.spiceLevel}
                onChange={(e) =>
                  setPrefs({ ...prefs, spiceLevel: e.target.value as StudentPreferences['spiceLevel'] })
                }
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              >
                <option value="mild">Mild</option>
                <option value="medium">Medium</option>
                <option value="spicy">Spicy</option>
              </select>
            </div>
            <div>
              <label htmlFor="prof-pay" className="block text-xs font-medium text-ink">
                Default payment method
              </label>
              <select
                id="prof-pay"
                value={prefs.defaultPaymentMethod}
                onChange={(e) =>
                  setPrefs({
                    ...prefs,
                    defaultPaymentMethod: e.target.value as StudentPreferences['defaultPaymentMethod'],
                  })
                }
                className="mt-1.5 min-h-10 w-full rounded-lg border border-line bg-canvas px-3 text-sm text-ink"
              >
                <option value="wallet">ID Card Wallet (Demo)</option>
                <option value="upi_demo">UPI / GPay (Demo)</option>
                <option value="cash_counter">Cash at Counter</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-line pt-5 text-sm">
            <p className="text-xs font-semibold text-ink">Notification preferences</p>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.notifyOrderUpdates}
                onChange={(e) => setPrefs({ ...prefs, notifyOrderUpdates: e.target.checked })}
                className="h-4 w-4 accent-action"
              />
              <span className="text-ink-secondary">Order acceptance, ready, and cancellation alerts</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs.notifyAnnouncements}
                onChange={(e) => setPrefs({ ...prefs, notifyAnnouncements: e.target.checked })}
                className="h-4 w-4 accent-action"
              />
              <span className="text-ink-secondary">Canteen announcements and closure notices</span>
            </label>
          </div>

          <Button type="submit">Save changes</Button>
        </form>

        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <p className="text-xs font-medium text-ink-muted">Assigned demo ID card</p>
            <p className="mt-1 font-mono text-lg font-bold text-ink">{activeStudent.idCard.cardUid}</p>
            <p className="mt-1 text-xs text-ink-secondary">
              Status: {activeStudent.idCard.isFrozen ? 'Frozen' : 'Active'}
            </p>
            <Link to="/student/wallet" className="mt-3 inline-block text-xs font-medium text-action hover:underline">
              Manage wallet &amp; card PIN
            </Link>
          </div>

          {allowDemoAuth && demoStudents.length > 0 && (
            <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
              <p className="text-xs font-semibold text-ink">Switch sandbox student</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Verify order history isolation (FR-H20) and per-student lunch tap-in state.
              </p>
              <ul className="mt-3 space-y-1.5">
                {demoStudents.map((stu) => (
                  <li key={stu.id}>
                    <button
                      type="button"
                      onClick={() => void loginAsRole('student', stu.id)}
                      className={cn(
                        'flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer',
                        stu.id === activeStudent.id
                          ? 'border-charcoal bg-charcoal text-white'
                          : 'border-line bg-canvas text-ink hover:bg-surface-subtle',
                      )}
                    >
                      <span className="font-medium">{stu.name}</span>
                      <span className="font-mono opacity-80">{stu.rollNumber ?? ''}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
