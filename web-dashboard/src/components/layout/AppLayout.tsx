import React, { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { useInsole } from "../../context/InsoleContext";
import { t } from "../../utils/i18n";
import { AccountCard, renderIcon } from "./AppSidebar";
import type { NavItem } from "./AppSidebar";
import { AlertBell } from "./AlertBell";
import { AppTopbar, BrandCard } from "./AppTopbar";
import { DeviceSwitcher } from "./DeviceSwitcher";
import { AppNavPill } from "./AppNavPill";
import { AppSearch } from "./AppSearch";

/**
 * AppLayout — the application shell, in the Cadra light register.
 *
 *   >= lg   a sticky header over the warm canvas: a white brand card on the
 *           left, the dark nav pill beside it, and search, bell and the
 *           account menu on its right. Content below runs to a 1400px cap.
 *   <  lg   the same header collapses to a compact brand row with the bell
 *           and a Menu button that opens the drawer. A drawer rather than a
 *           bottom bar because a seven item bottom row cannot hold a readable
 *           label at 360px, and an icon-only row is the failure mode this
 *           product's elderly audience cannot afford.
 *
 * The drawer is a real dialog: focus moves into it, Tab stays inside it, Escape
 * closes it, the page behind it cannot scroll, and focus returns to the button
 * that opened it.
 */

/**
 * What Tab can reach. Collected fresh on each key press rather than cached,
 * because the drawer's contents change (the search popup opens and closes, the
 * rail is rebuilt when the role arrives).
 */
const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

interface AppLayoutProps {
  links?: NavItem[];
  hasUnread?: boolean;
  unreadLabel?: string;
  userName?: string;
  userEmail?: string;
  onSignOut: () => void;
  deviceIds?: string[];
  deviceId?: string | null;
  onSelectDevice?: (id: string) => void;
  children?: ReactNode;
}

const AppLayout = ({
  links = [],
  hasUnread = false,
  userName,
  userEmail,
  onSignOut,
  deviceIds = [],
  deviceId = null,
  onSelectDevice = () => {},
  children,
}: AppLayoutProps) => {
  const { language } = useInsole();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const drawerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;

    previouslyFocused.current = document.activeElement as HTMLElement | null;
    drawerRef.current?.querySelector<HTMLElement>("a, button, input")?.focus?.();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setDrawerOpen(false);
        return;
      }

      // `aria-modal="true"` tells assistive technology the page behind is inert,
      // so focus has to behave that way too. Without this, Tab walks straight out
      // of the dialog and into the content it just declared unreachable.
      if (event.key !== "Tab") return;

      const drawer = drawerRef.current;
      if (!drawer) return;
      const focusables = Array.from(
        drawer.querySelectorAll<HTMLElement>(FOCUSABLE)
      );
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (!drawer.contains(active)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused.current?.focus?.();
    };
  }, [drawerOpen]);

  const drawerItem = ({ isActive }: { isActive: boolean }) =>
    [
      "flex min-h-[48px] items-center gap-3 rounded-tile px-3 text-body font-medium",
      "transition-colors duration-150",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset",
      isActive
        ? "bg-surface-3/70 font-semibold text-fg"
        : "text-muted hover:bg-surface-2 hover:text-fg",
    ].join(" ");

  return (
    <div className="min-h-[100dvh] bg-bg">
      {/* Header: one sticky bar over the warm canvas, two breakpoint rows.
          The mobile row keeps the compact brand and the drawer trigger; the
          desktop row pairs the brand card with the nav pill and the state
          controls. Destinations render in exactly one of the rows at a time
          and in exactly one element: the pill below `lg` gives way to the
          drawer, which is a dialog, not a second navigation. */}
      <header className="sticky top-0 z-40 bg-bg">
        {/* Mobile row */}
        <div className="flex h-16 items-center justify-between gap-3 border-b border-border px-4 sm:px-6 lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <img
              src="/icon.svg"
              alt=""
              width={32}
              height={32}
              className="h-8 w-8 shrink-0"
            />
            <span className="truncate font-heading text-h4 font-bold text-fg">
              {t("app.title", language)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {/* Which foot is on screen, when both are paired. The select is
                the only state control a phone gets besides the bell, because
                the drawer is for places, not for readings. */}
            <DeviceSwitcher
              deviceIds={deviceIds}
              deviceId={deviceId}
              onSelectDevice={onSelectDevice}
              className="w-28 shrink-0 sm:w-32"
            />
            {/* The alert queue lives on the bell, not in the rail, so a phone
                needs the same reach as a desktop. */}
            <AlertBell hasUnread={hasUnread} />

            <button
              ref={triggerRef}
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-expanded={drawerOpen}
              aria-controls="nav-drawer"
              className="relative inline-flex h-11 w-11 items-center justify-center rounded-control text-fg-2 transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
              <span className="sr-only">{t("nav.openMenu", language)}</span>
            </button>
          </div>
        </div>

        {/* Desktop row: brand card, nav pill, state controls. */}
        <div className="mx-auto hidden max-w-[1400px] items-center gap-3 px-4 pb-3 pt-4 sm:px-6 lg:flex lg:px-8">
          <BrandCard />
          <AppNavPill links={links} />
          <AppTopbar
            links={links}
            hasUnread={hasUnread}
            userName={userName}
            userEmail={userEmail}
            onSignOut={onSignOut}
            deviceIds={deviceIds}
            deviceId={deviceId}
            onSelectDevice={onSelectDevice}
          />
        </div>
      </header>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-scrim/40"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div
            ref={drawerRef}
            id="nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={t("nav.main", language)}
            className="absolute inset-y-0 left-0 flex w-[19rem] max-w-[88vw] flex-col overflow-y-auto rounded-r-rail border-y border-r border-border bg-surface"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-4">
              <div className="flex min-w-0 items-center gap-2">
                <img
                  src="/icon.svg"
                  alt=""
                  width={36}
                  height={36}
                  className="h-9 w-9 shrink-0"
                />
                <div className="min-w-0">
                  <p className="truncate font-heading text-h4 font-bold leading-tight text-fg">
                    {t("app.title", language)}
                  </p>
                  <p className="truncate text-micro uppercase text-muted">
                    {t("app.taglineShort", language)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-fg-2 transition-colors hover:bg-surface-2 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <X className="h-5 w-5" aria-hidden="true" />
                <span className="sr-only">{t("nav.closeMenu", language)}</span>
              </button>
            </div>

            <div className="border-b border-border p-3">
              <AppSearch links={links} />
            </div>

            <ul className="flex-1 space-y-1 p-3">
              {links.map((link) => (
                <li key={link.id}>
                  <NavLink
                    to={link.to}
                    end={link.to === "/"}
                    className={drawerItem}
                    onClick={() => setDrawerOpen(false)}
                  >
                    {renderIcon(link.icon)}
                    <span className="truncate">{link.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>

            <div className="space-y-3 border-t border-border p-3">
              <AccountCard
                name={userName}
                email={userEmail}
                onSignOut={onSignOut}
                language={language}
              />
            </div>
          </div>
        </div>
      )}

      {/* Content column */}
      <div>
        <main
          id="main-content"
          className="w-full px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8"
        >
          {/* No entrance animation: MOTION 1 forbids it on app pages, and the
              numbers below already update every second. The key still remounts
              the subtree per route, so a page cannot leak state into the next. */}
          <div key={location.pathname} className="mx-auto w-full max-w-[1400px]">
            {children}
          </div>

          <footer className="mx-auto mt-12 max-w-[1400px] border-t border-border pt-4 text-body-sm text-muted">
            {t("app.footer", language)}
          </footer>
        </main>
      </div>
    </div>
  );
};

export { AppLayout };
export default AppLayout;
