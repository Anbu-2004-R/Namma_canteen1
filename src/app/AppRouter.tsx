import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AdminLayout, AuthLayout, StaffLayout, StudentLayout } from '../layouts';
import { NotFoundPage, WorkspaceOverviewPage } from '../pages';
import { AdminAnalyticsPage } from '../pages/admin/AdminAnalyticsPage';
import { AdminAuditLogsPage } from '../pages/admin/AdminAuditLogsPage';
import { AdminComplaintsPage } from '../pages/admin/AdminComplaintsPage';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { AdminFeedbackPage } from '../pages/admin/AdminFeedbackPage';
import { AdminMenuPage } from '../pages/admin/AdminMenuPage';
import { AdminNotificationsPage } from '../pages/admin/AdminNotificationsPage';
import { AdminOrdersPage } from '../pages/admin/AdminOrdersPage';
import { AdminPaymentsPage } from '../pages/admin/AdminPaymentsPage';
import { AdminPermissionsPage } from '../pages/admin/AdminPermissionsPage';
import { AdminPriceHistoryPage } from '../pages/admin/AdminPriceHistoryPage';
import { AdminReconciliationPage } from '../pages/admin/AdminReconciliationPage';
import { AdminReportsPage } from '../pages/admin/AdminReportsPage';
import { AdminSettingsPage } from '../pages/admin/AdminSettingsPage';
import { AdminStallsSlotsPage } from '../pages/admin/AdminStallsSlotsPage';
import { AdminUsersPage } from '../pages/admin/AdminUsersPage';
import { LoginPage } from '../pages/auth/LoginPage';
import { RegisterPage } from '../pages/auth/RegisterPage';
import { NotificationsPage } from '../pages/shared/NotificationsPage';
import { StaffDashboardPage } from '../pages/staff/StaffDashboardPage';
import { StaffInventoryPage } from '../pages/staff/StaffInventoryPage';
import { StaffLiveQueuePage } from '../pages/staff/StaffLiveQueuePage';
import { StaffMissedPickupsPage } from '../pages/staff/StaffMissedPickupsPage';
import { StaffPaymentsPage } from '../pages/staff/StaffPaymentsPage';
import { StaffPreparationPage } from '../pages/staff/StaffPreparationPage';
import { StaffQrVerificationPage } from '../pages/staff/StaffQrVerificationPage';
import { StaffWalkInPage } from '../pages/staff/StaffWalkInPage';
import { QueueForecastPage } from '../pages/student/QueueForecastPage';
import { StudentCartPage } from '../pages/student/StudentCartPage';
import { StudentCheckoutPage } from '../pages/student/StudentCheckoutPage';
import { StudentHomePage } from '../pages/student/StudentHomePage';
import { StudentMenuPage } from '../pages/student/StudentMenuPage';
import { StudentOrderDetailPage } from '../pages/student/StudentOrderDetailPage';
import { StudentOrdersPage } from '../pages/student/StudentOrdersPage';
import { StudentProfilePage } from '../pages/student/StudentProfilePage';
import { StudentSupportPage } from '../pages/student/StudentSupportPage';
import { StudentWalletPage } from '../pages/student/StudentWalletPage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [pathname]);
  return null;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<WorkspaceOverviewPage />} />

        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>

        <Route path="/student" element={<StudentLayout />}>
          <Route index element={<StudentHomePage />} />
          <Route path="queue-forecast" element={<QueueForecastPage />} />
          <Route path="menu" element={<StudentMenuPage />} />
          <Route path="cart" element={<StudentCartPage />} />
          <Route path="checkout" element={<StudentCheckoutPage />} />
          <Route path="orders" element={<StudentOrdersPage />} />
          <Route path="orders/:orderId" element={<StudentOrderDetailPage />} />
          <Route path="wallet" element={<StudentWalletPage />} />
          <Route path="notifications" element={<NotificationsPage role="student" />} />
          <Route path="support" element={<StudentSupportPage />} />
          <Route path="profile" element={<StudentProfilePage />} />
        </Route>

        <Route path="/staff" element={<StaffLayout />}>
          <Route index element={<StaffDashboardPage />} />
          <Route path="queue" element={<StaffLiveQueuePage />} />
          <Route path="preparation" element={<StaffPreparationPage />} />
          <Route path="inventory" element={<StaffInventoryPage />} />
          <Route path="missed-pickups" element={<StaffMissedPickupsPage />} />
          <Route path="payments" element={<StaffPaymentsPage />} />
          <Route path="walk-in" element={<StaffWalkInPage />} />
          <Route path="qr-verification" element={<StaffQrVerificationPage />} />
          <Route path="notifications" element={<NotificationsPage role="staff" />} />
          <Route path="activity" element={<Navigate to="/staff/queue" replace />} />
        </Route>

        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="menu" element={<AdminMenuPage />} />
          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="inventory" element={<StaffInventoryPage isAdmin />} />
          <Route path="payments" element={<AdminPaymentsPage />} />
          <Route path="audit-logs" element={<AdminAuditLogsPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
          <Route path="canteens" element={<AdminStallsSlotsPage key="stalls" initialTab="stalls" />} />
          <Route path="stalls" element={<Navigate to="/admin/canteens" replace />} />
          <Route path="pickup-slots" element={<AdminStallsSlotsPage key="slots" initialTab="slots" />} />
          <Route path="staff" element={<AdminUsersPage key="staff" mode="staff" />} />
          <Route path="students" element={<AdminUsersPage key="students" mode="students" />} />
          <Route path="permissions" element={<AdminPermissionsPage />} />
          <Route path="complaints" element={<AdminComplaintsPage />} />
          <Route path="feedback" element={<AdminFeedbackPage />} />
          <Route path="price-history" element={<AdminPriceHistoryPage />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
          <Route path="reports" element={<AdminReportsPage />} />
          <Route path="reconciliation" element={<AdminReconciliationPage />} />
          <Route path="notifications" element={<AdminNotificationsPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
