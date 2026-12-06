import React, { useEffect, useState } from "react";
import { Activity, BatteryMedium, Download, Trash2 } from "lucide-react";
import { MAX_PACKET_GAP_MS, useInsole } from "../../context/InsoleContext";
import { useUser } from "../../context/UserContext";
import { t } from "../../utils/i18n";
import { adminErrorCopy, type AdminErrorCopy } from "../../utils/adminErrors";
import { AdminEmpty, AdminPageHeader, AdminSection } from "./AdminPrimitives";
import { logAdminAction } from "../../utils/adminAudit";
import {
  GlassButton,
  GlassInput,
  StatusBanner,
  StatusChip,
} from "../../components/ui/GlassComponents";
import {
  ARCHIVE_ROW_LIMIT,
  deleteKeys,
  deviceHistoryPath,
  deviceIncidentsPath,
  scanStaleIncidents,
  scanStaleReadings,
  subscribeToAllUserDevices,
  subscribeToDeviceIds,
  subscribeToDeviceReadings,
} from "../../services/firebaseRealtime";
import type { MappedReading } from "../../types/insole";

/** One warning a device may miss before it counts as offline, matching the
 * patient dashboard's own live/stale boundary. */
const OFFLINE_AFTER_MS = MAX_PACKET_GAP_MS;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Rows one destructive action may delete. Repeat the action to continue. */
const PRUNE_ROW_LIMIT = 20_000;
/** The fleet view lists at most this many cards; the count says the rest exist. */
const FLEET_PAGE = 50;

interface DeviceCardProps {
  deviceId: string;
  owner: string | null;
  language: string;
  /** One clock for the whole fleet, so every card judges the same instant. */
  now: number;
}

/** Trigger a browser download of one JSON object. */
const downloadJson = (filename: string, payload: unknown) => {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

/** One device: live latest packet, online state, and retention controls. */
const DeviceCard = ({ deviceId, owner, language, now }: DeviceCardProps) => {
  const [latest, setLatest] = useState<MappedReading | null>(null);
  const [days, setDays] = useState("30");
  const [busy, setBusy] = useState<"archive" | "prune" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<AdminErrorCopy | null>(null);
  const { user } = useUser();

  useEffect(
    () =>
      subscribeToDeviceReadings(
        deviceId,
        (reading) => {
          setLatest(reading);
          setError(null);
        },
        (err) => setError(adminErrorCopy(err))
      ),
    [deviceId]
  );

  const online =
    latest?.timestamp != null && now - latest.timestamp < OFFLINE_AFTER_MS;

  /** Cutoff in ms, or null when the input is not a usable day count. */
  const cutoff = (): number | null => {
    const parsed = Number(days);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 365) return null;
    return Date.now() - parsed * DAY_MS;
  };

  const handleArchive = async () => {
    const before = cutoff();
    setError(null);
    setNotice(null);
    setWarning(null);
    if (before === null) {
      setWarning("admin.devices.invalidDays");
      return;
    }

    setBusy("archive");
    try {
      const [readings, incidents] = await Promise.all([
        scanStaleReadings(deviceId, before),
        scanStaleIncidents(deviceId, before),
      ]);

      downloadJson(`${deviceId}-history-${days}d.json`, {
        deviceId,
        days: Number(days),
        exportedAt: new Date().toISOString(),
        readings: readings.rows,
        incidents: incidents.rows,
      });

      setNotice(
        t("admin.devices.archiveResult", language, {
          rows: readings.keys.length,
          incidents: incidents.keys.length,
        })
      );
      if (readings.truncated || incidents.truncated) {
        setWarning(
          t("admin.devices.archiveTruncated", language, { limit: ARCHIVE_ROW_LIMIT })
        );
      }
    } catch (err) {
      setError(adminErrorCopy(err));
    } finally {
      setBusy(null);
    }
  };

  const handlePrune = async () => {
    const before = cutoff();
    setError(null);
    setNotice(null);
    setWarning(null);
    if (before === null) {
      setWarning("admin.devices.invalidDays");
      return;
    }

    setBusy("prune");
    try {
      const [readings, incidents] = await Promise.all([
        scanStaleReadings(deviceId, before, PRUNE_ROW_LIMIT),
        scanStaleIncidents(deviceId, before, PRUNE_ROW_LIMIT),
      ]);
      const total = readings.keys.length + incidents.keys.length;

      if (total === 0) {
        setNotice(t("admin.devices.nothingToPrune", language, { days }));
        return;
      }

      // Deleting more than one pass covers would hold the tab open for hours;
      // the operator repeats the action instead of waiting on an invisible one.
      if (readings.truncated || incidents.truncated) {
        setWarning(
          t("admin.devices.pruneTooMany", language, { limit: PRUNE_ROW_LIMIT })
        );
        return;
      }

      const confirmed = window.confirm(
        t("admin.devices.confirmPrune", language, {
          rows: readings.keys.length,
          incidents: incidents.keys.length,
          days,
        })
      );
      if (!confirmed) return;

      const readingResult = await deleteKeys(
        deviceHistoryPath(deviceId),
        readings.keys
      );
      const incidentResult = await deleteKeys(
        deviceIncidentsPath(deviceId),
        incidents.keys
      );
      const deleted = readingResult.deleted + incidentResult.deleted;
      const failed = readingResult.failed + incidentResult.failed;

      setNotice(t("admin.devices.pruneResult", language, { deleted, failed }));

      await logAdminAction(
        { uid: user?.uid ?? "", email: user?.email ?? null },
        "device.prune",
        deviceId,
        `${deleted} rows older than ${days}d`
      ).catch(() => setWarning("admin.auditError"));
    } catch (err) {
      setError(adminErrorCopy(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <AdminSection
      title={t("admin.devices.one", language, { id: deviceId })}
      action={
        <StatusChip
          level={online ? "safe" : "warning"}
          label={
            online
              ? t("admin.devices.online", language)
              : t("admin.devices.offline", language)
          }
          size="sm"
        />
      }
    >
      <div className="space-y-4 pb-2">
        {error && (
          <StatusBanner
            tone="danger"
            title={t(error.message, language)}
            nextAction={t(error.next, language)}
          />
        )}

        <dl className="divide-y divide-border-strong">
          <div className="flex items-center justify-between gap-4 py-2">
            <dt className="text-body-sm text-muted">{t("admin.devices.owner", language)}</dt>
            <dd className="text-body-sm font-medium text-fg">
              {owner || t("admin.users.noDevice", language)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-2">
            <dt className="text-body-sm text-muted">{t("admin.devices.battery", language)}</dt>
            <dd className="flex items-center gap-2 text-body-sm font-medium text-fg">
              <BatteryMedium className="h-4 w-4 text-muted" aria-hidden="true" />
              {Number.isFinite(latest?.batteryPercent ?? NaN)
                ? `${Math.round(latest?.batteryPercent as number)}${t(
                    "metrics.unit.percent",
                    language
                  )}`
                : t("common.notAvailable", language)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 py-2">
            <dt className="text-body-sm text-muted">{t("admin.devices.lastSeen", language)}</dt>
            <dd className="text-body-sm font-medium text-fg">
              {latest?.timestamp
                ? new Date(latest.timestamp).toLocaleString(
                    language === "id" ? "id-ID" : "en-GB"
                  )
                : t("common.notAvailable", language)}
            </dd>
          </div>
        </dl>

        <div>
          <p className="text-label uppercase text-fg-2">
            {t("admin.devices.retention", language)}
          </p>
          <p className="mt-1 max-w-prose text-body-sm text-muted">
            {t("admin.devices.retentionBody", language)}
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div className="w-40">
              <GlassInput
                id={`retention-${deviceId}`}
                type="number"
                inputMode="numeric"
                min={1}
                max={365}
                label={t("admin.devices.days", language)}
                value={days}
                onChange={(event) => setDays(event.target.value)}
              />
            </div>
            <GlassButton
              type="button"
              variant="outline"
              disabled={busy !== null}
              onClick={handleArchive}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {busy === "archive"
                ? t("admin.devices.working", language)
                : t("admin.devices.archive", language)}
            </GlassButton>
            <GlassButton
              type="button"
              variant="quiet"
              disabled={busy !== null}
              onClick={handlePrune}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {busy === "prune"
                ? t("admin.devices.working", language)
                : t("admin.devices.prune", language)}
            </GlassButton>
          </div>

          {warning && (
            <p className="mt-2 text-body-sm text-warning-ink" role="status">
              {t(warning, language, { limit: ARCHIVE_ROW_LIMIT })}
            </p>
          )}
          {notice && (
            <p className="mt-2 text-body-sm text-muted" role="status">
              {notice}
            </p>
          )}
        </div>
      </div>
    </AdminSection>
  );
};

/**
 * AdminDevicesPage — the fleet, read from `/devices`.
 *
 * The legacy single-tenant `readings/latest` card is gone: a console that can
 * only see one foot cannot administer a clinic.
 */
const AdminDevicesPage = () => {
  const { language } = useInsole();
  const [deviceIds, setDeviceIds] = useState<string[]>([]);
  const [fleetSize, setFleetSize] = useState(0);
  const [pairings, setPairings] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<AdminErrorCopy | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // "Online" is a claim about the present; a reading that stopped arriving
  // must not keep saying Online. One timer drives every card.
  useEffect(() => {
    const tick = window.setInterval(
      () => setNow(Date.now()),
      OFFLINE_AFTER_MS
    );
    return () => window.clearInterval(tick);
  }, []);

  useEffect(
    () =>
      subscribeToDeviceIds(
        (ids) => {
          setFleetSize(ids.length);
          setDeviceIds(ids.slice(0, FLEET_PAGE));
          setError(null);
        },
        (err) => setError(adminErrorCopy(err))
      ),
    []
  );

  useEffect(() => subscribeToAllUserDevices(setPairings), []);

  const ownerOf = (deviceId: string) =>
    Object.entries(pairings).find(([, ids]) => ids.includes(deviceId))?.[0] ?? null;

  return (
    <section className="space-y-5 lg:space-y-6">
      <AdminPageHeader
        title={t("admin.nav.devices", language)}
        subtitle={t("admin.devices.title", language)}
      />

      {error && (
        <StatusBanner
          tone="danger"
          title={t(error.message, language)}
          nextAction={t(error.next, language)}
        />
      )}

      {deviceIds.length === 0 ? (
        <AdminEmpty
          icon={
            <Activity className="mx-auto h-6 w-6 text-muted" aria-hidden="true" />
          }
          title={t("admin.devices.none", language)}
          body={t("admin.devices.noneBody", language)}
          action={
            <p className="text-body-sm text-muted">
              {t("admin.devices.emptyNext", language)}
            </p>
          }
        />
      ) : (
        <>
          {fleetSize > deviceIds.length && (
            <p className="text-body-sm text-muted" role="status">
              {t("admin.devices.truncatedFleet", language, {
                shown: deviceIds.length,
                total: fleetSize,
              })}
            </p>
          )}
          <div className="grid grid-cols-1 gap-x-10 lg:grid-cols-2">
            {deviceIds.map((id) => (
              <DeviceCard
                key={id}
                deviceId={id}
                owner={ownerOf(id)}
                language={language}
                now={now}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
};

export default AdminDevicesPage;
