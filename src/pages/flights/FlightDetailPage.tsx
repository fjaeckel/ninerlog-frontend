import { formatHobbsReading } from '../../lib/hobbs';
import { useState, type ReactNode } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../stores/authStore';
import { ArrowLeft, Lock, Pencil, Trash2, Plane, PlaneTakeoff, PlaneLanding, ShieldCheck } from 'lucide-react';
import { useFlight, useDeleteFlight } from '../../hooks/useFlights';
import FlightForm from '../../components/flights/FlightForm';
import FlightRouteCard from '../../components/flights/FlightRouteCard';
import FlightRouteHeading from '../../components/flights/FlightRouteHeading';
import FlightNeighborNav from '../../components/flights/FlightNeighborNav';
import { DeleteFlightDialog } from '../../components/logbook/DeleteFlightDialog';
import { FlightHistoryCard } from '../../components/logbook/FlightHistory';
import { FormModal } from '../../components/ui/FormModal';
import { PageWrapper } from '../../components/ui/PageWrapper';
import { SignatureSection } from '../../components/flights/SignatureSection';
import { FlightCrewCard } from '../../components/flights/FlightCrewCard';
import {
  FLIGHT_FUNCTION_BADGE,
  displayPicName,
  flightFunctionKind,
  flightFunctionLabel,
} from '../../components/flights/flightTableColumns';
import { SkeletonCard } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { DataTile, DataTileGrid } from '../../components/ui/DataTile';
import { useFormatPrefs } from '../../hooks/useFormatPrefs';
import { formatAirportLabel, splitAirportLabel } from '../../lib/airport';
import { cn } from '../../lib/cn';

export default function FlightDetailPage() {
  const { flightId } = useParams<{ flightId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  // The list's query string, passed back on return navigation.
  const listState = location.state as { listSearch?: string; listIndex?: number } | null;
  const listSearch = listState?.listSearch ?? '';
  const listIndex = listState?.listIndex;
  const flightsListPath = `/flights${listSearch}`;
  const { t } = useTranslation('flights');
  const { data: flight, isLoading, error } = useFlight(flightId || '');
  const deleteFlight = useDeleteFlight();
  const [showEditForm, setShowEditForm] = useState(false);
  const { fmtDateTime, fmtDateLong, fmtDuration, decSep: decimalSeparator } = useFormatPrefs();
  const selfName = useAuthStore((s) => s.user?.name);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  if (isLoading) {
    return (
      <PageWrapper maxWidth="list" role="status" aria-label={t('detail.loadingFlightDetails')}>
        <div className="animate-pulse space-y-6">
          <div className="h-4 w-32 bg-slate-200 dark:bg-slate-700 rounded" />
          <div className="h-8 w-64 bg-slate-200 dark:bg-slate-700 rounded" />
          <div className="h-4 w-48 bg-slate-200 dark:bg-slate-700 rounded" />
          <div className="grid gap-6 md:grid-cols-2">
            <SkeletonCard className="h-64" />
            <SkeletonCard className="h-64" />
            <SkeletonCard className="h-48" />
            <SkeletonCard className="h-32" />
          </div>
        </div>
        <span className="sr-only">{t('detail.loadingFlightDetails')}</span>
      </PageWrapper>
    );
  }

  if (error || !flight) {
    return (
      <PageWrapper maxWidth="list">
        <ErrorState
          title={t('detail.flightNotFound')}
          message={t('detail.flightNotFoundMessage')}
          onRetry={() => navigate(flightsListPath)}
        />
      </PageWrapper>
    );
  }

  const blockOnly = (flight.flightTimeMethod ?? 'block') === 'block' && flight.manualTotalTime == null &&
    flight.hobbsStartTenths == null && flight.hobbsEndTenths == null;
  const picName = displayPicName(flight, selfName);
  const totalLandings = flight.allLandings;
  const totalTakeoffs = flight.takeoffsDay + flight.takeoffsNight;

  // Airport names resolved by the API; null falls back to the stored location.
  const departureLabel = formatAirportLabel(flight.departureIcao, flight.departureAirportName);
  const arrivalLabel = formatAirportLabel(flight.arrivalIcao, flight.arrivalAirportName);
  const departure = splitAirportLabel(flight.departureIcao, flight.departureAirportName);
  const arrival = splitAirportLabel(flight.arrivalIcao, flight.arrivalAirportName);

  const functionKind = flightFunctionKind(flight);
  const pilotFunction = functionKind === 'dual' ? 'Dual' : flightFunctionLabel(functionKind, t);

  const hasInstrumentData =
    (flight.ifrTime ?? 0) > 0 ||
    (flight.actualInstrumentTime ?? 0) > 0 ||
    (flight.simulatedInstrumentTime ?? 0) > 0 ||
    (flight.holds ?? 0) > 0 ||
    (flight.approachesCount ?? 0) > 0 ||
    (flight.approaches && flight.approaches.length > 0) ||
    !!flight.isIpc;

  const hasTrainingData =
    (flight.simulatedFlightTime ?? 0) > 0 ||
    (flight.groundTrainingTime ?? 0) > 0 ||
    (flight.multiPilotTime ?? 0) > 0 ||
    !!flight.fstdType ||
    !!flight.isFlightReview ||
    !!flight.isProficiencyCheck;

  const hasRemarksData =
    !!flight.remarks || !!flight.instructorName || !!flight.instructorComments || !!flight.endorsements;

  const handleDelete = async (reason?: string) => {
    await deleteFlight.mutateAsync({ id: flight.id, reason });
    navigate(flightsListPath);
  };

  // Only the times this flight actually logged get a tile.
  const timeTiles = [
    { key: 'pic', label: t('fields.picTime'), minutes: flight.picTime, entered: !!flight.picTimeOverride },
    { key: 'dual', label: t('detail.dualTime'), minutes: flight.dualTime, entered: !!flight.dualTimeOverride },
    { key: 'solo', label: t('fields.soloTime'), minutes: flight.soloTime },
    { key: 'crossCountry', label: t('detail.crossCountry'), minutes: flight.crossCountryTime },
    { key: 'night', label: t('fields.nightTime'), minutes: flight.nightTime },
    { key: 'sic', label: t('detail.sicTime'), minutes: flight.sicTime ?? 0 },
    { key: 'picus', label: t('fields.picusTime'), minutes: flight.picusTime ?? 0 },
    { key: 'spic', label: t('fields.spicTime'), minutes: flight.spicTime ?? 0 },
    { key: 'relief', label: t('fields.reliefTime'), minutes: flight.reliefTime ?? 0 },
    { key: 'examiner', label: t('fields.examinerTime'), minutes: flight.examinerTime ?? 0 },
    { key: 'dualGiven', label: t('detail.dualGiven'), minutes: flight.dualGivenTime ?? 0 },
  ].filter((tile) => tile.minutes > 0 || tile.entered);

  const instrumentTiles = [
    { key: 'ifr', label: t('fields.ifrTime'), value: flight.ifrTime, format: fmtDuration },
    {
      key: 'actual',
      label: t('fields.actualInstrumentTime'),
      value: flight.actualInstrumentTime ?? 0,
      format: fmtDuration,
    },
    {
      key: 'simulated',
      label: t('fields.simulatedInstrumentTime'),
      value: flight.simulatedInstrumentTime ?? 0,
      format: fmtDuration,
    },
    { key: 'holds', label: t('fields.holds'), value: flight.holds ?? 0, format: String },
    { key: 'approaches', label: t('fields.approaches'), value: flight.approachesCount ?? 0, format: String },
  ].filter((tile) => tile.value > 0);

  const trainingTiles = [
    { key: 'sim', label: t('fields.simulatedFlightTime'), minutes: flight.simulatedFlightTime ?? 0 },
    { key: 'ground', label: t('fields.groundTrainingTime'), minutes: flight.groundTrainingTime ?? 0 },
    { key: 'multiPilot', label: t('fields.multiPilotTime'), minutes: flight.multiPilotTime ?? 0 },
  ].filter((tile) => tile.minutes > 0);

  const trainingFlags = [
    { key: 'flightReview', label: t('fields.isFlightReview'), on: !!flight.isFlightReview },
    { key: 'proficiencyCheck', label: t('fields.isProficiencyCheck'), on: !!flight.isProficiencyCheck },
  ].filter((flag) => flag.on);

  return (
    <PageWrapper maxWidth="list">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          onClick={() => navigate(flightsListPath)}
          className="inline-flex min-h-[44px] items-center gap-1 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('detail.backToFlights')}
        </button>
        <FlightNeighborNav
          flightId={flight.id}
          listSearch={listSearch}
          listIndex={listIndex}
          keyboard={!showEditForm && !showDeleteConfirm}
        />
      </div>

      {/* Hero — the list card's header at page scale */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex items-start gap-3 border-l-4 border-blue-600 bg-slate-50 px-4 py-3 dark:border-blue-500 dark:bg-slate-700/40">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
              {fmtDateLong(flight.date)}
            </p>
            {flight.isSimulator ? (
              <h1 className="mt-1 text-2xl font-bold leading-tight tracking-tight text-slate-800 sm:text-3xl dark:text-slate-100">
                {flight.fstdType || t('simulatorEntry')}
              </h1>
            ) : (
              <FlightRouteHeading
                as="h1"
                size="page"
                className="mt-1"
                departure={departure}
                arrival={arrival}
                title={`${departureLabel} → ${arrivalLabel}`}
              />
            )}
          </div>
          <div className="shrink-0 text-right">
            <p className="font-mono text-2xl font-bold leading-none tabular-nums text-slate-800 dark:text-slate-100">
              {fmtDuration(flight.totalTime)}
            </p>
            <span
              className={cn(
                'mt-1.5 inline-flex text-[11px] font-semibold',
                FLIGHT_FUNCTION_BADGE[functionKind]
              )}
            >
              {pilotFunction}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 px-4 py-3">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs dark:bg-slate-700/60">
            <Plane className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{flight.aircraftReg}</span>
            <span className="truncate text-slate-500 dark:text-slate-400">{flight.aircraftType}</span>
          </span>
          {totalLandings > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs dark:bg-slate-700/60">
              <PlaneLanding className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
              <span className="text-slate-500 dark:text-slate-400">{t('tableLdg')}</span>
              <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                {totalLandings}
              </span>
            </span>
          )}
          {flight.signatureId && (
            <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700 dark:bg-green-900/30 dark:text-green-400">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              {t('signed')}
            </span>
          )}
        </div>
      </div>

      {/* Actions — full-width and thumb-reachable on a phone */}
      <div className="mt-3 mb-5">
        <div className="flex gap-2 sm:justify-end">
          <button
            onClick={() => setShowEditForm(true)}
            className="btn-secondary min-h-[44px] flex-1 sm:flex-none"
            aria-label={t('editFlightAriaLabel', { departure: flight.departureIcao, arrival: flight.arrivalIcao })}
          >
            <Pencil className="w-4 h-4" />
            {t('detail.edit')}
          </button>
          <button
            onClick={() => setShowDeleteConfirm(true)}
            disabled={!!flight.signatureId}
            aria-describedby={flight.signatureId ? 'signed-delete-hint' : undefined}
            className="btn-secondary min-h-[44px] flex-1 sm:flex-none hover:bg-red-50 hover:text-red-700 hover:border-red-300 dark:hover:bg-red-900/20 dark:hover:text-red-400"
            aria-label={t('deleteFlightAriaLabel', { departure: flight.departureIcao, arrival: flight.arrivalIcao })}
          >
            <Trash2 className="w-4 h-4" />
            {t('detail.delete')}
          </button>
        </div>
        {flight.signatureId && (
          <p id="signed-delete-hint" className="form-helper flex items-center gap-1.5 sm:justify-end">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {t('logbook:delete.signedHint')}
          </p>
        )}
      </div>

      {/* Delete Confirm Dialog */}
      <DeleteFlightDialog
        open={showDeleteConfirm}
        onConfirm={handleDelete}
        onCancel={() => setShowDeleteConfirm(false)}
        isLoading={deleteFlight.isPending}
      />

      {/* Edit Form Modal */}
      <FormModal
        open={showEditForm}
        onClose={() => setShowEditForm(false)}
        title={t('editFlight')}
        size="xl"
      >
        <FlightForm flightId={flight.id} onClose={() => setShowEditForm(false)} />
      </FormModal>

      {flight.isPassenger && (
        <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
          {t('passengerHelper')}
        </div>
      )}

      {/* Flight details — md: route over sign-off | times; xl: route | times | sign-off */}
      <div className="grid items-start gap-4 md:grid-cols-2 md:grid-rows-[auto_1fr] xl:grid-cols-3 xl:grid-rows-none">
        {/* Aircraft & Route */}
        <FlightRouteCard flight={flight} />

        <div className="flex flex-col gap-4 md:col-start-2 md:row-span-2 xl:row-span-1">
          {/* Flight Times */}
          <div className="card">
            <h2 className="section-title mb-3">{t(blockOnly ? 'detail.blockTimes' : 'detail.flightTimes')}</h2>
            <DataTileGrid>
              <DataTile
                label={t(blockOnly ? 'detail.totalBlockTime' : 'hobbs.total')}
                value={fmtDuration(flight.totalTime)}
                mono
                emphasis
              />
              {!blockOnly && <DataTile label={t('hobbs.method')} value={t(flight.flightTimeMethod === 'manual' ? 'durationEntry.manual' : flight.flightTimeMethod === 'hobbs' ? 'hobbs.hobbs' : 'hobbs.block')} />}
              {(flight.hobbsStartTenths != null || flight.hobbsEndTenths != null) && <>
                <DataTile label={t('hobbs.hobbsStart')} value={formatHobbsReading(flight.hobbsStartTenths, decimalSeparator) || '—'} mono />
                <DataTile label={t('hobbs.hobbsEnd')} value={formatHobbsReading(flight.hobbsEndTenths, decimalSeparator) || '—'} mono />
              </>}
              {flight.manualTotalTime != null && flight.flightTimeMethod !== 'manual' && <DataTile label={t('timeSource.overriddenTotal')} value={fmtDuration(flight.manualTotalTime)} />}
              <DataTile label={t('detail.pilotFunction')} value={pilotFunction} />
              {timeTiles.map(({ key, label, minutes, entered }) => (
                <DataTile key={key} label={label} value={fmtDuration(minutes)} hint={entered ? t('detail.entered') : undefined} mono />
              ))}
              {picName && (
                <DataTile className="col-span-2" label={t('fields.picName')} value={picName} />
              )}
            </DataTileGrid>
          </div>

          {/* Takeoffs & Landings */}
          {!flight.isSimulator && (
          <div className="card">
            <h2 className="section-title mb-3">{t('detail.takeoffsAndLandings')}</h2>
            <DataTileGrid>
              <DataTile
                icon={<PlaneTakeoff className="h-3 w-3" />}
                label={t('detail.totalTakeoffs')}
                value={String(totalTakeoffs)}
                hint={t('detail.dayNightSplit', { day: flight.takeoffsDay, night: flight.takeoffsNight })}
                mono
              />
              <DataTile
                icon={<PlaneLanding className="h-3 w-3" />}
                label={t('detail.totalLandings')}
                value={String(totalLandings)}
                hint={t('detail.dayNightSplit', { day: flight.landingsDay, night: flight.landingsNight })}
                mono
              />
            </DataTileGrid>
          </div>
          )}

          {/* Instrument & Approaches */}
          {hasInstrumentData && (
            <div className="card">
              <h2 className="section-title mb-3">{t('detail.instrumentAndApproaches')}</h2>
              {instrumentTiles.length > 0 && (
                <DataTileGrid>
                  {instrumentTiles.map(({ key, label, value, format }) => (
                    <DataTile key={key} label={label} value={format(value)} mono />
                  ))}
                </DataTileGrid>
              )}
              {flight.isIpc && (
                <p className="mt-3">
                  <span className="badge-info">{t('fields.isIpc')}</span>
                </p>
              )}
              {flight.approaches && flight.approaches.length > 0 && (
                <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-700">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
                    {t('fields.approaches')}
                  </p>
                  <ul className="space-y-1.5">
                    {flight.approaches.map((a, idx) => (
                      <li
                        key={idx}
                        className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-700/30"
                      >
                        <span className="badge-info text-xs">
                          {t(`approachTypes.${a.type}`, { defaultValue: a.type })}
                        </span>
                        <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                          {a.airport || '—'}
                          {a.runway ? ` · RWY ${a.runway}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Training & Currency */}
          {hasTrainingData && (
            <div className="card">
              <h2 className="section-title mb-3">{t('detail.trainingAndCurrency')}</h2>
              <DataTileGrid>
                {trainingTiles.map(({ key, label, minutes }) => (
                  <DataTile key={key} label={label} value={fmtDuration(minutes)} mono />
                ))}
                {flight.fstdType && <DataTile label={t('fields.fstdType')} value={flight.fstdType} />}
              </DataTileGrid>
              {trainingFlags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {trainingFlags.map(({ key, label }) => (
                    <span key={key} className="badge-info">
                      {label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Remarks & Comments */}
          {hasRemarksData && (
            <div className="card">
              <h2 className="section-title mb-3">{t('detail.remarksAndComments')}</h2>
              <div className="space-y-2.5">
                <TextBlock label={t('fields.remarks')} value={flight.remarks} />
                <TextBlock label={t('detail.instructor')} value={flight.instructorName} />
                <TextBlock label={t('detail.instructorComments')} value={flight.instructorComments} />
                <TextBlock label={t('fields.endorsements')} value={flight.endorsements} />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4 md:col-start-1 md:row-start-2 xl:col-start-3 xl:row-start-1">
          {/* Instructor Signature */}
          <SignatureSection flight={flight} />

          {/* Crew Members */}
          <FlightCrewCard flight={flight} />

          <FlightHistoryCard flightId={flight.id} />
        </div>
      </div>

      {/* Metadata */}
      <div className="mt-6 text-xs text-slate-400 dark:text-slate-500 text-center">
        {t('detail.created', { date: fmtDateTime(flight.createdAt) })}
        {flight.updatedAt !== flight.createdAt &&
          ` · ${t('detail.updated', { date: fmtDateTime(flight.updatedAt) })}`}
      </div>
    </PageWrapper>
  );
}

/**
 * A free-text field, boxed like the tiles beside it. Renders nothing when
 * the flight has no such text.
 */
function TextBlock({ label, value }: { label: string; value?: string | null }): ReactNode {
  if (!value) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-700/30">
      <p className="text-[11px] font-medium uppercase leading-tight tracking-wide text-slate-400 dark:text-slate-500">
        {label}
      </p>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-slate-200">{value}</p>
    </div>
  );
}
