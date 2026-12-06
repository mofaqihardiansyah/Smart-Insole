import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, RotateCcw, TriangleAlert } from "lucide-react";
import { useInsole } from "../../context/InsoleContext";
import { useUser } from "../../context/UserContext";
import { t } from "../../utils/i18n";
import { adminErrorCopy, type AdminErrorCopy } from "../../utils/adminErrors";
import { AdminEmpty, AdminPageHeader } from "./AdminPrimitives";
import { logAdminAction } from "../../utils/adminAudit";
import {
  GlassButton,
  GlassTable,
  GlassTableCell,
  GlassTableRow,
  StatusBanner,
  StatusChip,
} from "../../components/ui/GlassComponents";
import {
  acknowledgeIncident,
  clearIncidentAck,
  subscribeToDeviceIds,
  subscribeToIncidents,
  subscribeToTriage,
  type IncidentEntry,
  type TriageMark,
} from "../../services/firebaseRealtime";

type Triaged = IncidentEntry & { deviceId: string; ack: TriageMark | null };

/** The console lists one row per warning episode, so the ceiling is episodes. */
const INCIDENT_LIMIT = 200;
const FLEET_PAGE = 50;

/**
 * AdminIncidentsPage — warning episodes across the fleet, with triage.
 *
 * The device writes one row per episode under `/devices/<id>/incidents/<start>`:
 * opened when the level becomes warning, closed when the foot is relieved. The
 * console therefore lists events, not seconds, and a warning from last week is
 * still here. The "done" mark lives in `/triage/<deviceId>/<start>` so
 * acknowledging an incident never rewrites a measurement.
 */
const AdminIncidentsPage = () => {
  const { language } = useInsole();
  const { user } = useUser();

  const [deviceIds, setDeviceIds] = useState<string[]>([]);
  const [fleetSize, setFleetSize] = useState(0);
  const [incidents, setIncidents] = useState<Record<string, IncidentEntry[]>>({});
  const [triage, setTriage] = useState<Record<string, Record<string, TriageMark>>>({});
  const [filter, setFilter] = useState<"all" | "open" | "closed">("all");
  const [error, setError] = useState<AdminErrorCopy | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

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

  useEffect(() => {
    const unsubscribers = deviceIds.flatMap((id) => [
      subscribeToIncidents(
        id,
        (rows) => setIncidents((prev) => ({ ...prev, [id]: rows })),
        INCIDENT_LIMIT,
        (err) => setError(adminErrorCopy(err))
      ),
      subscribeToTriage(
        id,
        (marks) => setTriage((prev) => ({ ...prev, [id]: marks })),
        () => {
          /* denied or not deployed: rows simply render as open */
        }
      ),
    ]);
    return () => unsubscribers.forEach((unsub) => unsub());
  }, [deviceIds]);

  const { rows, total } = useMemo<{ rows: Triaged[]; total: number }>(() => {
    const all = deviceIds.flatMap((deviceId) =>
      (incidents[deviceId] ?? []).map((row) => ({
        ...row,
        deviceId,
        ack: triage[deviceId]?.[row.id] ?? null,
      }))
    );
    const filtered = all.filter((row) =>
      filter === "all" ? true : row.status === filter
    );
    return {
      rows: filtered.sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0)),
      total: all.length,
    };
  }, [deviceIds, incidents, triage, filter]);

  const handleAck = async (row: Triaged, done: boolean) => {
    const key = `${row.deviceId}/${row.id}`;
    if (busyKey !== null) return;

    setError(null);
    setBusyKey(key);
    try {
      if (done) {
        await acknowledgeIncident(row.deviceId, row.id, user?.uid ?? "");
      } else {
        await clearIncidentAck(row.deviceId, row.id);
      }
      try {
        await logAdminAction(
          { uid: user?.uid ?? "", email: user?.email ?? null },
          done ? "incident.ack" : "incident.unack",
          key,
          null
        );
      } catch {
        /* triage is what matters here; audit failure is not worth blocking */
      }
    } catch (err) {
      setError(adminErrorCopy(err));
    } finally {
      setBusyKey(null);
    }
  };

  const unavailable = t("common.notAvailable", language);
  const peakOf = (row: Triaged) =>
    row.peakKpa === null
      ? unavailable
      : `${Math.round(row.peakKpa)} ${t("metrics.unit.kpa", language)}`;
  const durationOf = (row: Triaged) =>
    row.sustainedDurationSec === null
      ? unavailable
      : `${Math.round(row.sustainedDurationSec)} ${t("metrics.unit.seconds", language)}`;
  const timeOf = (row: Triaged) =>
    row.startedAt
      ? new Date(row.startedAt).toLocaleString(language === "id" ? "id-ID" : "en-GB")
      : unavailable;

  const ackAction = (row: Triaged) => {
    const busy = busyKey === `${row.deviceId}/${row.id}`;
    return (
      <GlassButton
        type="button"
        size="sm"
        variant={row.ack ? "quiet" : "outline"}
        disabled={busyKey !== null}
        onClick={() => handleAck(row, !row.ack)}
      >
        {row.ack ? (
          <>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t("admin.incidents.unack", language)}
          </>
        ) : (
          <>
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {busy
              ? t("admin.devices.working", language)
              : t("admin.incidents.ack", language)}
          </>
        )}
      </GlassButton>
    );
  };

  const statusChip = (row: Triaged) => (
    <StatusChip
      level={row.status === "open" ? "warning" : "safe"}
      label={
        row.status === "open"
          ? t("admin.incidents.ongoing", language)
          : t("admin.incidents.ended", language)
      }
      size="sm"
    />
  );

  return (
    <section className="space-y-5 lg:space-y-6">
      <AdminPageHeader
        title={t("admin.nav.incidents", language)}
        subtitle={t("admin.incidents.subtitle", language)}
      />

      {error && (
        <StatusBanner
          tone="danger"
          title={t(error.message, language)}
          nextAction={t(error.next, language)}
        />
      )}

      {fleetSize > deviceIds.length && (
        <p className="text-body-sm text-muted" role="status">
          {t("admin.devices.truncatedFleet", language, {
            shown: deviceIds.length,
            total: fleetSize,
          })}
        </p>
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <p className="text-body-sm text-muted">
            {t("admin.incidents.count", language, { count: rows.length })}
          </p>
          <div className="flex flex-wrap gap-2">
            {(["all", "open", "closed"] as const).map((value) => (
              <GlassButton
                key={value}
                type="button"
                size="sm"
                variant="outline"
                className={
                  filter === value ? "border-fg font-semibold text-fg" : "text-muted"
                }
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {value === "open"
                  ? t("admin.incidents.ongoing", language)
                  : value === "closed"
                    ? t("admin.incidents.ended", language)
                    : t("admin.incidents.all", language)}
              </GlassButton>
            ))}
          </div>
        </div>

        {rows.length === 0 ? (
          <AdminEmpty
            icon={
              <TriangleAlert className="mx-auto h-6 w-6 text-muted" aria-hidden="true" />
            }
            title={t(
              total > 0 ? "admin.incidents.emptyFiltered" : "admin.incidents.empty",
              language
            )}
            body={t(
              total > 0
                ? "admin.incidents.emptyFilteredBody"
                : "admin.incidents.emptyBody",
              language
            )}
            action={
              total === 0 ? (
                <p className="mx-auto max-w-prose text-body-sm text-muted">
                  {t("admin.incidents.legacyNote", language)}
                </p>
              ) : undefined
            }
          />
        ) : (
          <>
            <div className="hidden md:block">
              <GlassTable>
                <thead>
                  <GlassTableRow>
                    <GlassTableCell as="th" scope="col">
                      {t("admin.audit.time", language)}
                    </GlassTableCell>
                    <GlassTableCell as="th" scope="col">
                      {t("admin.incidents.device", language)}
                    </GlassTableCell>
                    <GlassTableCell as="th" scope="col">
                      {t("admin.incidents.peak", language)}
                    </GlassTableCell>
                    <GlassTableCell as="th" scope="col">
                      {t("admin.incidents.duration", language)}
                    </GlassTableCell>
                    <GlassTableCell as="th" scope="col">
                      {t("admin.incidents.status", language)}
                    </GlassTableCell>
                    <GlassTableCell as="th" scope="col">
                      {t("admin.incidents.actions", language)}
                    </GlassTableCell>
                  </GlassTableRow>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <GlassTableRow key={`${row.deviceId}-${row.id}`}>
                      <GlassTableCell>
                        <span className="whitespace-nowrap tabular-data">{timeOf(row)}</span>
                      </GlassTableCell>
                      <GlassTableCell>{row.deviceId}</GlassTableCell>
                      <GlassTableCell>
                        <span className="tabular-data">{peakOf(row)}</span>
                      </GlassTableCell>
                      <GlassTableCell>
                        <span className="tabular-data">{durationOf(row)}</span>
                      </GlassTableCell>
                      <GlassTableCell>{statusChip(row)}</GlassTableCell>
                      <GlassTableCell>{ackAction(row)}</GlassTableCell>
                    </GlassTableRow>
                  ))}
                </tbody>
              </GlassTable>
            </div>

            {/* A table cannot reflow; below md the episode is a stacked record. */}
            <ul className="divide-y divide-border-strong border-t border-border md:hidden">
              {rows.map((row) => (
                <li key={`${row.deviceId}-${row.id}`} className="px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="tabular-data text-body-sm font-medium text-fg">
                      {timeOf(row)}
                    </span>
                    {statusChip(row)}
                  </div>
                  <p className="mt-1 break-words text-body-sm text-muted">
                    {row.deviceId}
                  </p>
                  <dl className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-label uppercase text-muted">
                        {t("admin.incidents.peak", language)}
                      </dt>
                      <dd className="tabular-data text-body-sm">{peakOf(row)}</dd>
                    </div>
                    <div>
                      <dt className="text-label uppercase text-muted">
                        {t("admin.incidents.duration", language)}
                      </dt>
                      <dd className="tabular-data text-body-sm">{durationOf(row)}</dd>
                    </div>
                  </dl>
                  <div className="mt-3">{ackAction(row)}</div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
};

export default AdminIncidentsPage;
