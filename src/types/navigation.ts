import type { DeliveryTrack, PermissionCode, UserRole } from './domain';

export type RouteGroup = 'auth' | UserRole;

export interface AppRouteDefinition {
  readonly id: string;
  readonly path: string;
  readonly label: string;
  readonly title: string;
  readonly group: RouteGroup;
  readonly section?: 'operations' | 'governance' | 'roadmap';
  readonly track: DeliveryTrack;
  readonly phase: string;
  readonly requirements: string;
  readonly summary: string;
  readonly capabilities: readonly string[];
  readonly requiredPermission?: PermissionCode;
  readonly showInPrimaryNav?: boolean;
  readonly showInMobileNav?: boolean;
}
