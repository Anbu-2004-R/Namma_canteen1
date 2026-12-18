import { STAFF_ROUTES } from '../navigation';
import { SidebarShell, type SidebarSection } from './SidebarShell';

const STAFF_SECTIONS: readonly SidebarSection[] = [
  {
    id: 'staff-operations',
    heading: 'Track B · Operations',
    routes: STAFF_ROUTES.filter((route) => route.section === 'operations'),
  },
  {
    id: 'staff-roadmap',
    heading: 'Track A · Counter tools',
    routes: STAFF_ROUTES.filter((route) => route.section === 'roadmap'),
    collapsible: true,
  },
];

export function StaffLayout() {
  return (
    <SidebarShell
      role="staff"
      roleLabel="Staff"
      rootPath="/staff"
      sections={STAFF_SECTIONS}
      allRoutes={STAFF_ROUTES}
    />
  );
}
