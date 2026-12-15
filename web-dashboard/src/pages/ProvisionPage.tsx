import React, { useState } from "react";
import { Bluetooth, CheckCircle2, Lock, Wifi } from "lucide-react";
import {
  GlassButton,
  GlassCard,
  GlassInput,
  PageHeader,
  PanelHeader,
  StatePanel,
  StateRetry,
} from "../components/ui/GlassComponents";
import { useInsole } from "../context/InsoleContext";
import { useBleProvision } from "../hooks/useBleProvision";
import { t } from "../utils/i18n";

/**
 * ProvisionPage, the one screen that gives the board a network.
 *
 * The flow is a single panel that changes state rather than a wizard: the board
 * answers asynchronously, and a step counter would claim progress the page does
 * not control. Everything on screen is read from the device or from the browser
 * API; nothing is estimated.
 *
 * The password field is cleared as soon as it is handed to the hook, and the
 * hook keeps it only for the length of the write.
 */
const ProvisionPage = () => {
  const { language } = useInsole();
  const {
    phase,
    deviceName,
    info,
    networks,
    selectedSsid,
    error,
    ip,
    connect,
    submit,
    reset,
    retry,
  } = useBleProvision();

  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [ssidError, setSsidError] = useState<string | null>(null);

  const busy =
    phase === "selecting" ||
    phase === "scanning" ||
    phase === "sending" ||
    phase === "connecting";

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = ssid.trim();
    if (!trimmed) {
      setSsidError(t("provision.ssidRequired", language));
      return;
    }
    setSsidError(null);
    submit(trimmed, password);
    setPassword("");
  };

  const handleFinish = () => {
    setSsid("");
    setPassword("");
    setSsidError(null);
    reset();
  };

  const failureMessage = (code: string | null) => {
    switch (code) {
      case "auth":
        return t("provision.failedAuth", language);
      case "notfound":
        return t("provision.failedNotFound", language);
      case "badreq":
        return t("provision.failedBadreq", language);
      case "timeout":
        return t("provision.failedTimeout", language);
      default:
        return t("provision.failedLink", language);
    }
  };

  const stepPanel = () => {
    switch (phase) {
      case "unsupported":
        return (
          <StatePanel
            variant="empty"
            title={t("provision.unsupportedTitle", language)}
            description={t("provision.unsupportedBody", language)}
            nextAction={t("provision.unsupportedNext", language)}
          />
        );

      case "idle":
        return (
          <StatePanel
            variant="empty"
            title={t("provision.idleTitle", language)}
            description={t("provision.idleBody", language)}
            action={
              <GlassButton onClick={() => void connect()}>
                <Bluetooth className="h-4 w-4" aria-hidden="true" />
                {t("provision.search", language)}
              </GlassButton>
            }
            nextAction={t("provision.idleNext", language)}
          />
        );

      case "selecting":
        return (
          <StatePanel
            variant="loading"
            title={t("provision.selectingTitle", language)}
            description={t("provision.selectingBody", language)}
          />
        );

      case "connected":
      case "scanning":
        return (
          <StatePanel
            variant="loading"
            title={t("provision.scanningTitle", language)}
            description={t("provision.scanningBody", language)}
          />
        );

      case "sending":
        return (
          <StatePanel
            variant="loading"
            title={t("provision.sendingTitle", language)}
            description={t("provision.sendingBody", language)}
          />
        );

      case "connecting":
        return (
          <StatePanel
            variant="loading"
            title={t("provision.connectingTitle", language, {
              ssid: selectedSsid ?? ssid,
            })}
            description={t("provision.connectingBody", language)}
          />
        );

      case "done":
        return (
          <div className="space-y-5">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-safe"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-body-base font-semibold text-fg">
                  {t("provision.doneTitle", language)}
                </p>
                <p className="mt-1 text-body-sm text-muted">
                  {t("provision.doneBody", language)}
                </p>
              </div>
            </div>

            <dl className="divide-y divide-border-strong rounded-control border border-border px-4">
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-body-sm text-muted">
                  {t("provision.doneIp", language)}
                </dt>
                <dd className="tabular-data text-body-sm font-medium text-fg">
                  {ip ?? t("device.unavailable", language)}
                </dd>
              </div>
            </dl>

            <p className="text-body-sm text-muted">
              {t("provision.donePairing", language)}
            </p>

            <GlassButton variant="outline" onClick={handleFinish}>
              {t("provision.finish", language)}
            </GlassButton>
          </div>
        );

      case "failed":
        return (
          <StatePanel
            variant="error"
            title={t("provision.failedTitle", language)}
            description={failureMessage(error)}
            action={
              <StateRetry
                onRetry={retry}
                label={t("provision.retry", language)}
              />
            }
          />
        );

      case "disconnected":
        return (
          <StatePanel
            variant="error"
            title={t("provision.disconnectedTitle", language)}
            description={t("provision.disconnectedBody", language)}
            action={
              <GlassButton onClick={() => void connect()}>
                <Bluetooth className="h-4 w-4" aria-hidden="true" />
                {t("provision.reconnect", language)}
              </GlassButton>
            }
          />
        );

      default:
        return null;
    }
  };

  return (
    <section className="space-y-5 lg:space-y-6">
      <PageHeader
        title={t("provision.title", language)}
        subtitle={t("provision.subtitle", language)}
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <GlassCard>
          <PanelHeader
            title={t("provision.panelStep", language)}
            subtitle={deviceName ?? t("provision.devicePending", language)}
            divided
          />

          <div className="pt-5">
            {info && (
              <dl className="mb-5 grid gap-x-6 gap-y-2 rounded-control border border-border bg-surface-2 px-4 py-3 sm:grid-cols-3">
                <div>
                  <dt className="text-body-sm text-muted">
                    {t("provision.deviceLabel", language)}
                  </dt>
                  <dd className="text-body-sm font-medium text-fg">{info.id}</dd>
                </div>
                <div>
                  <dt className="text-body-sm text-muted">
                    {t("provision.firmwareLabel", language)}
                  </dt>
                  <dd className="tabular-data text-body-sm font-medium text-fg">
                    {info.fw}
                  </dd>
                </div>
                <div>
                  <dt className="text-body-sm text-muted">
                    {t("provision.networkLabel", language)}
                  </dt>
                  <dd className="text-body-sm font-medium text-fg">
                    {info.network || t("provision.networkNone", language)}
                  </dd>
                </div>
              </dl>
            )}

            {stepPanel()}

            {phase === "networks" && (
              <form className="space-y-5" onSubmit={handleSubmit} noValidate>
                {networks.length > 0 ? (
                  <fieldset>
                    <legend className="text-body-sm font-medium text-fg">
                      {t("provision.networksLabel", language)}
                    </legend>
                    <div className="mt-2 divide-y divide-border-strong rounded-control border border-border">
                      {networks.map((network) => (
                        <label
                          key={network.ssid}
                          className="flex min-h-[44px] cursor-pointer items-center gap-3 px-3 py-2 hover:bg-surface-2"
                        >
                          <input
                            type="radio"
                            name="wifi-network"
                            value={network.ssid}
                            checked={ssid === network.ssid}
                            onChange={() => {
                              setSsid(network.ssid);
                              setSsidError(null);
                            }}
                            className="h-4 w-4 shrink-0 accent-primary"
                          />
                          {network.secured ? (
                            <Lock
                              className="h-4 w-4 shrink-0 text-muted"
                              aria-hidden="true"
                            />
                          ) : (
                            <Wifi
                              className="h-4 w-4 shrink-0 text-muted"
                              aria-hidden="true"
                            />
                          )}
                          <span className="min-w-0 flex-1 truncate text-body-sm text-fg">
                            {network.ssid}
                          </span>
                          <span className="tabular-data shrink-0 text-body-sm text-muted">
                            {t("provision.signal", language, {
                              rssi: network.rssi,
                            })}
                          </span>
                          <span className="sr-only">
                            {network.secured
                              ? t("provision.secured", language)
                              : t("provision.open", language)}
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ) : (
                  <StatePanel
                    variant="empty"
                    title={t("provision.scanEmptyTitle", language)}
                    description={t("provision.scanEmptyBody", language)}
                    nextAction={t("provision.scanEmptyNext", language)}
                  />
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <GlassInput
                    label={t("provision.ssidLabel", language)}
                    value={ssid}
                    onChange={(event) => {
                      setSsid(event.target.value);
                      setSsidError(null);
                    }}
                    placeholder={t("provision.ssidPlaceholder", language)}
                    error={ssidError ?? undefined}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                  <GlassInput
                    type="password"
                    label={t("provision.passwordLabel", language)}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    hint={t("provision.passwordHint", language)}
                    autoComplete="new-password"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <GlassButton type="submit" disabled={busy}>
                    {t("provision.submit", language)}
                  </GlassButton>
                  <GlassButton
                    type="button"
                    variant="outline"
                    onClick={retry}
                    disabled={busy}
                  >
                    {t("provision.rescan", language)}
                  </GlassButton>
                </div>
              </form>
            )}
          </div>
        </GlassCard>

        <GlassCard>
          <PanelHeader
            title={t("provision.requirements", language)}
            divided
          />
          <div className="space-y-4 pt-5">
            <ul className="space-y-3 text-body-sm text-fg-2">
              <li className="flex gap-2">
                <span aria-hidden="true" className="text-muted">
                  1.
                </span>
                {t("provision.reqBand", language)}
              </li>
              <li className="flex gap-2">
                <span aria-hidden="true" className="text-muted">
                  2.
                </span>
                {t("provision.reqSecurity", language)}
              </li>
              <li className="flex gap-2">
                <span aria-hidden="true" className="text-muted">
                  3.
                </span>
                {t("provision.reqBrowser", language)}
              </li>
              <li className="flex gap-2">
                <span aria-hidden="true" className="text-muted">
                  4.
                </span>
                {t("provision.reqPrivacy", language)}
              </li>
            </ul>
            <p className="border-t border-border pt-4 text-body-sm text-muted">
              {t("provision.windowNote", language)}
            </p>
          </div>
        </GlassCard>
      </div>
    </section>
  );
};

export default ProvisionPage;
