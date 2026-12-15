import React from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { useAuth } from "./hooks/useAuth";
import { usePairedDevice } from "./hooks/usePairedDevice";
import { InsoleProvider, useInsole } from "./context/InsoleContext";
import { UserProvider, useUser } from "./context/UserContext";
import { t } from "./utils/i18n";
import { AppLayout } from "./components/layout/AppLayout";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { AlertModal } from "./components/dashboard/AlertModal";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import DashboardPage from "./pages/DashboardPage";
import MonitoringPage from "./pages/MonitoringPage";
import HistoryPage from "./pages/HistoryPage";
import DevicePage from "./pages/DevicePage";
import ProvisionPage from "./pages/ProvisionPage";
import SettingsPage from "./pages/SettingsPage";
import ProfilePage from "./pages/ProfilePage";
import NotificationsPage from "./pages/NotificationsPage";
import AdminOverviewPage from "./pages/admin/AdminOverviewPage";
import AdminUsersPage from "./pages/admin/AdminUsersPage";
import AdminDevicesPage from "./pages/admin/AdminDevicesPage";
import AdminIncidentsPage from "./pages/admin/AdminIncidentsPage";
import { AdminLayout } from "./components/layout/AdminLayout";
import { RequireAdmin } from "./components/layout/RequireAdmin";
import DeactivatedScreen from "./pages/DeactivatedScreen";

/** One destination in the shell navigation. */
interface NavLinkItem {
  id: string;
  to: string;
  label: string;
  icon: string;
}

/**
 * Navigation is built from the URL, not from component state, so the highlight
 * can never disagree with the page you are on.
 *
 * The order is the order a carer actually uses it: read the pressure, watch the
 * trend, review what happened, check the hardware, adjust the limits, then the
 * account.
 *
 * Notifications is deliberately absent from the pill. An alert queue is a state
 * of the app rather than a place in it, so the bell in the top bar opens a
 * summary card and the full notification settings live on Settings.
 */
const buildNavLinks = (language: string): NavLinkItem[] => {
  return [
    { id: "dashboard", to: "/", label: t("nav.dashboard", language), icon: "Home" },
    { id: "monitoring", to: "/monitoring", label: t("nav.monitoring", language), icon: "Chart" },
    { id: "history", to: "/history", label: t("nav.history", language), icon: "History" },
    { id: "device", to: "/device", label: t("nav.device", language), icon: "Device" },
    { id: "settings", to: "/settings", label: t("nav.settings", language), icon: "Settings" },
    { id: "profile", to: "/profile", label: t("nav.profile", language), icon: "User" },
  ];
};

function App() {
  return (
    <Router>
      {/*
        The boundary wraps the shell rather than sitting inside it, so a throw
        from the auth hook, from either provider and from every page lands in
        the fallback, not only a throw from a page. Because it is above the
        providers it reads no context: its copy resolves through the
        dictionary's own default language.
      */}
      <ErrorBoundary>
        <AppShell />
      </ErrorBoundary>
    </Router>
  );
}

/**
 * The provider sits above the auth gate so language and live data are
 * shared by the public pages too: the landing page renders the real heatmap.
 *
 * `autoConnect` only becomes true once a user is signed in, so an anonymous
 * visitor never opens a Realtime Database connection.
 */
function AppShell() {
  const { user, loading, displayName, role, active, logout } = useAuth();
  const { deviceIds, deviceId, selectDevice } = usePairedDevice(user?.uid);

  return (
    <InsoleProvider
      autoConnect={Boolean(user)}
      deviceId={deviceId}
      deviceIds={deviceIds}
    >
      <UserProvider
        value={{ user, displayName, role, signOut: logout }}
      >
        <div className="min-h-[100dvh] bg-bg">
          <a href="#main-content" className="skip-link">
            <SkipLabel />
          </a>

          {loading ? (
            <Splash />
          ) : user && active === false ? (
            <DeactivatedScreen onSignOut={logout} />
          ) : user ? (
            <ProtectedApp
              deviceIds={deviceIds}
              deviceId={deviceId}
              onSelectDevice={selectDevice}
            />
          ) : (
            <PublicApp />
          )}
        </div>
      </UserProvider>
    </InsoleProvider>
  );
}

const SkipLabel = () => {
  const { language } = useInsole();
  return t("app.skipToContent", language);
};

/**
 * The first paint. It holds still on purpose: MOTION 1 permits motion only where
 * it carries state, and a ring that turns forever while nothing else does reads
 * as decoration competing with the numbers that start arriving a moment later.
 * The mark and the announced sentence say what the ring said, without the motion.
 */
const Splash = () => {
  const { language } = useInsole();
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[100dvh] flex-col items-center justify-center gap-5 px-4"
    >
      <img
        src="/icon.svg"
        alt=""
        aria-hidden="true"
        width={56}
        height={56}
        className="h-14 w-14"
      />
      <p className="text-body-sm text-muted">{t("app.loading", language)}</p>
    </div>
  );
};

/* ========================= Public routes ========================= */

function PublicApp() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/" element={<LandingPage />} />
      {/* Anything unknown goes home rather than showing a blank screen. */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

/* ======================== Protected routes ======================= */

function ProtectedApp({
  deviceIds,
  deviceId,
  onSelectDevice,
}: {
  deviceIds: string[];
  deviceId: string | null;
  onSelectDevice: (id: string) => void;
}) {
  const {
    language,
    unreadIncidentCount,
    alertOpen,
    risk,
    riskScore,
    acknowledgeIncidents,
    isMuted,
    toggleMute,
  } = useInsole();
  const { user, displayName, signOut } = useUser();
  const location = useLocation();

  const links = buildNavLinks(language);

  // The verification page is a full-page auth task, not a dashboard view.
  if (location.pathname.replace(/\/+$/, "") === "/verify-email") {
    return <VerifyEmailPage />;
  }

  /**
   * The console is a different application surface: its own shell, its own
   * navigation, no alert bell and no early-warning dialog. Sharing the patient
   * shell would keep two different jobs in one header.
   */
  if (location.pathname === "/admin" || location.pathname.startsWith("/admin/")) {
    return (
      <RequireAdmin>
        <AdminLayout>
          <Routes>
            <Route path="/admin" element={<AdminOverviewPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/devices" element={<AdminDevicesPage />} />
            <Route path="/admin/incidents" element={<AdminIncidentsPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </AdminLayout>
      </RequireAdmin>
    );
  }

  return (
    <>
      <AppLayout
        links={links}
        hasUnread={unreadIncidentCount > 0}
        unreadLabel={String(unreadIncidentCount)}
        userName={displayName}
        userEmail={user?.email as string | undefined}
        onSignOut={signOut}
        deviceIds={deviceIds}
        deviceId={deviceId}
        onSelectDevice={onSelectDevice}
      >
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/monitoring" element={<MonitoringPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/device" element={<DevicePage />} />
          {/* Reachable from the device page only: setting up a network is a
              bench action, not a destination in the navigation. */}
          <Route path="/device/provision" element={<ProvisionPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          {/* Login and register stay reachable while signed in for account
              switching, but they are not linked from the navigation. */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppLayout>

      {/* One early-warning dialog for the whole patient app, so an alert raised
          on the dashboard is still present after navigating. */}
      <AlertModal
        open={alertOpen}
        title={t("alert.warningTitle", language)}
        body={t("alert.warningBody", language)}
        advice={`${t("risk.score", language)}: ${riskScore} / 100`}
        dismissLabel={t("alert.dismiss", language)}
        muteLabel={t("alert.mute", language)}
        unmuteLabel={t("alert.unmute", language)}
        isMuted={isMuted}
        onToggleMute={toggleMute}
        onDismiss={acknowledgeIncidents}
      />
    </>
  );
}

export default App;
