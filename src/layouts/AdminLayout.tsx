import { ADMIN_ROUTES } from '../navigation';
import { SidebarShell, type SidebarSection } from './SidebarShell';

const ADMIN_SECTIONS: readonly SidebarSection[] = [
  {
    id: 'admin-operations',
    heading: 'Track B · Operations',
    routes: ADMIN_ROUTES.filter((route) => route.section === 'operations'),
  },
  {
    id: 'admin-governance',
    heading: 'Track B · Governance',
    routes: ADMIN_ROUTES.filter((route) => route.section === 'governance'),
  },
  {
    id: 'admin-roadmap',
    heading: 'Track A · Full platform',
    routes: ADMIN_ROUTES.filter((route) => route.section === 'roadmap'),
    collapsible: true,
  },
];

export function AdminLayout() {
  return (
    <SidebarShell
      role="admin"
      roleLabel="Admin"
      rootPath="/admin"
      sections={ADMIN_SECTIONS}
      allRoutes={ADMIN_ROUTES}
    />
  );
}
