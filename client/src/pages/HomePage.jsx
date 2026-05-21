import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { clearAuthSession, getAuthSession } from '../services/auth';
import {
  fetchHomeDashboard,
  updateDashboardDoseStatus,
} from '../services/records';

const weekDays = [
  { key: 'sunday', label: 'S' },
  { key: 'monday', label: 'M' },
  { key: 'tuesday', label: 'T' },
  { key: 'wednesday', label: 'W' },
  { key: 'thursday', label: 'T' },
  { key: 'friday', label: 'F' },
  { key: 'saturday', label: 'S' },
];

function formatTimeLabel(value) {
  if (!value) {
    return '';
  }

  const [rawHours = '0', rawMinutes = '0'] = String(value).split(':');
  const hours = Number(rawHours);
  const minutes = Number(rawMinutes);

  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDateOnly(value) {
  if (!value) {
    return 'Not provided';
  }

  return new Date(value).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function sortEntriesByTime(entries) {
  return [...entries].sort((first, second) => first.time.localeCompare(second.time));
}

function normalizeActiveTreatment(treatment) {
  return {
    id: treatment.treatment_id,
    name: treatment.treatment_name ?? '',
    description: treatment.treatment_description ?? '',
    startDate: treatment.treatment_start_date ?? '',
    endDate: treatment.treatment_end_date ?? '',
    status: treatment.treatment_status ?? 'active',
  };
}

function normalizeScheduleRow(row) {
  return {
    treatmentId: row.treatment_id,
    doseScheduleId: row.dose_schedule_id,
    doseTime: row.dose_time ? String(row.dose_time).slice(0, 5) : '',
    doseUnits: row.dose_units ?? 1,
    daysOfWeek: Array.isArray(row.days_of_week) ? row.days_of_week : [],
    medicationName: row.medicine_name_snapshot ?? '',
    medicationDosage: row.dosage_snapshot ?? '',
  };
}

function normalizeTodayDose(dose) {
  return {
    doseScheduleId: dose.dose_schedule_id,
    doseLogId: dose.dose_log_id ?? null,
    treatmentId: dose.treatment_id,
    treatmentName: dose.treatment_name ?? '',
    medicationId: dose.medicine_id,
    medicationName: dose.medicine_name_snapshot ?? '',
    medicationDosage: dose.dosage_snapshot ?? '',
    doseTime: dose.dose_time ? String(dose.dose_time).slice(0, 5) : '',
    scheduledDateTime: dose.scheduled_datetime,
    takenDateTime: dose.taken_datetime ?? null,
    doseStatus: dose.dose_status ?? 'scheduled',
  };
}

function normalizeDoseStatusResponse(dose) {
  return {
    doseScheduleId: dose.dose_schedule_id,
    doseLogId: dose.dose_log_id ?? null,
    treatmentId: dose.treatment_id,
    treatmentName: dose.treatment_name ?? '',
    medicationId: dose.medicine_id,
    medicationName: dose.medicine_name_snapshot ?? '',
    medicationDosage: dose.dosage_snapshot ?? '',
    doseTime: dose.dose_time ? String(dose.dose_time).slice(0, 5) : '',
    scheduledDateTime: dose.scheduled_datetime,
    takenDateTime: dose.taken_datetime ?? null,
    doseStatus: dose.dose_status ?? 'scheduled',
  };
}

function isDoseTaken(dose) {
  return dose.doseStatus === 'taken' || dose.doseStatus === 'late';
}

function isDosePastDue(dose, now) {
  return !isDoseTaken(dose) && new Date(dose.scheduledDateTime) < now;
}

function buildTreatmentScheduleMap(scheduleRows) {
  const grouped = new Map();

  for (const row of scheduleRows) {
    const currentTreatment = grouped.get(row.treatmentId) ?? {};

    for (const dayIndex of row.daysOfWeek) {
      const day = weekDays[dayIndex];

      if (!day || !row.doseTime) {
        continue;
      }

      const nextEntries = sortEntriesByTime([
        ...(currentTreatment[day.key] ?? []),
        {
          id: `${row.doseScheduleId}-${day.key}`,
          medicationName: row.medicationName,
          medicationDosage: row.medicationDosage,
          doseUnits: row.doseUnits,
          time: row.doseTime,
        },
      ]);

      currentTreatment[day.key] = nextEntries;
    }

    grouped.set(row.treatmentId, currentTreatment);
  }

  return grouped;
}

export default function HomePage() {
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState(null);
  const [todayDoses, setTodayDoses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [isTodayModalOpen, setIsTodayModalOpen] = useState(false);
  const [selectedTreatmentDay, setSelectedTreatmentDay] = useState(null);
  const [updatingDoseId, setUpdatingDoseId] = useState(null);
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const session = getAuthSession();
  const token = session?.token;

  useEffect(() => {
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }

    async function loadDashboard() {
      try {
        const response = await fetchHomeDashboard();
        const data = response.data?.data ?? {};
        const activeTreatments = Array.isArray(data.activeTreatments)
          ? data.activeTreatments.map(normalizeActiveTreatment)
          : [];
        const activeTreatmentSchedules = Array.isArray(data.activeTreatmentSchedules)
          ? data.activeTreatmentSchedules.map(normalizeScheduleRow)
          : [];
        const normalizedTodayDoses = Array.isArray(data.todayDoses)
          ? data.todayDoses.map(normalizeTodayDose)
          : [];

        setDashboard({
          user: data.user ?? null,
          treatmentCounts: data.treatmentCounts ?? { active: 0, inactive: 0 },
          activeTreatments,
          activeTreatmentSchedules,
        });
        setTodayDoses(normalizedTodayDoses);
        setErrorMessage('');
      } catch (error) {
        const status = error.response?.status;
        const message =
          error.response?.data?.error ?? 'Unable to load home dashboard.';

        if (status === 401) {
          clearAuthSession();
          navigate('/login', { replace: true });
          return;
        }

        setErrorMessage(message);
      } finally {
        setIsLoading(false);
      }
    }

    loadDashboard();
  }, [navigate, token]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setCurrentTime(new Date());
    }, 60000);

    return () => window.clearInterval(intervalId);
  }, []);

  const activeTreatmentSchedulesByTreatment = useMemo(
    () => buildTreatmentScheduleMap(dashboard?.activeTreatmentSchedules ?? []),
    [dashboard],
  );

  const sortedTodayDoses = useMemo(
    () => [...todayDoses].sort((first, second) => first.doseTime.localeCompare(second.doseTime)),
    [todayDoses],
  );

  const todayDoseSummary = useMemo(() => {
    const total = todayDoses.length;
    const remaining = todayDoses.filter((dose) => !isDoseTaken(dose)).length;
    const pastDue = todayDoses.filter((dose) => isDosePastDue(dose, currentTime)).length;

    return {
      total,
      remaining,
      pastDue,
    };
  }, [currentTime, todayDoses]);

  const welcomeName =
    dashboard?.user?.fullName ||
    [session?.user?.firstName, session?.user?.lastName].filter(Boolean).join(' ') ||
    'there';

  function openTodayModal() {
    setIsTodayModalOpen(true);
  }

  function closeTodayModal() {
    setIsTodayModalOpen(false);
  }

  function openTreatmentDayModal(treatment, day) {
    const treatmentSchedule =
      activeTreatmentSchedulesByTreatment.get(treatment.id) ?? {};

    setSelectedTreatmentDay({
      treatmentId: treatment.id,
      treatmentName: treatment.name,
      dayKey: day.key,
      dayName: day.key.charAt(0).toUpperCase() + day.key.slice(1),
      entries: treatmentSchedule[day.key] ?? [],
    });
  }

  function closeTreatmentDayModal() {
    setSelectedTreatmentDay(null);
  }

  async function handleDoseToggle(dose, isChecked) {
    setUpdatingDoseId(dose.doseScheduleId);

    try {
      const response = await updateDashboardDoseStatus(dose.doseScheduleId, {
        isTaken: isChecked,
      });
      const updatedDose = normalizeDoseStatusResponse(response.data?.data ?? {});

      setTodayDoses((current) =>
        current.map((item) =>
          item.doseScheduleId === dose.doseScheduleId ? updatedDose : item,
        ),
      );
    } catch (error) {
      const status = error.response?.status;
      const message =
        error.response?.data?.error ?? 'Unable to update dose status.';

      if (status === 401) {
        clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }

      toast.error(message);
    } finally {
      setUpdatingDoseId(null);
    }
  }

  return (
    <main className="min-h-screen bg-hero-grid px-4 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-4xl flex-col overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 shadow-glow backdrop-blur">
        <Navbar />

        <div className="flex min-h-0 flex-1 px-5 py-8 sm:px-8">
          <div className="flex min-h-0 w-full flex-col overflow-hidden rounded-[2rem] border border-brand-primary/10 bg-gradient-to-br from-brand-soft via-white to-brand-secondary/10 p-6 shadow-sm sm:p-8">
            {isLoading ? (
              <p className="text-base text-brand-ink/75">Loading home dashboard...</p>
            ) : errorMessage ? (
              <p className="text-base text-red-600">{errorMessage}</p>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-hidden">
                <div className="grid gap-4 lg:grid-cols-3">
                  <section className="rounded-[1.75rem] bg-white px-5 py-5 shadow-sm">
                    <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                      Greeting
                    </p>
                    <h1 className="mt-3 text-2xl font-semibold leading-tight text-brand-ink">
                      Welcome, {welcomeName}
                    </h1>
                    <p className="mt-3 text-sm leading-6 text-brand-ink/70">
                      Let's review what awaits you today.
                    </p>
                  </section>

                  <button
                    type="button"
                    onClick={() => navigate('/treatments')}
                    className="rounded-[1.75rem] bg-white px-5 py-5 text-left shadow-sm transition hover:bg-brand-soft"
                  >
                    <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                      Treatments
                    </p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                      <div className="rounded-2xl bg-brand-soft/60 px-4 py-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-primary/70">
                          Active
                        </p>
                        <p className="mt-2 text-3xl font-semibold text-brand-ink">
                          {dashboard?.treatmentCounts?.active ?? 0}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-slate-100 px-4 py-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-600">
                          Inactive
                        </p>
                        <p className="mt-2 text-3xl font-semibold text-brand-ink">
                          {dashboard?.treatmentCounts?.inactive ?? 0}
                        </p>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={openTodayModal}
                    className="rounded-[1.75rem] bg-white px-5 py-5 text-left shadow-sm transition hover:bg-brand-soft"
                  >
                    <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                      Today&apos;s Medication
                    </p>
                    <div className="mt-4 grid gap-3">
                      <div className="rounded-2xl bg-brand-soft/60 px-4 py-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-primary/70">
                          Total
                        </p>
                        <p className="mt-2 text-3xl font-semibold text-brand-ink">
                          {todayDoseSummary.total}
                        </p>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-2">
                        <div className="rounded-2xl bg-emerald-50 px-4 py-3">
                          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-700">
                            Left
                          </p>
                          <p className="mt-2 text-2xl font-semibold text-brand-ink">
                            {todayDoseSummary.remaining}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-red-50 px-4 py-3">
                          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-red-700">
                            Past due
                          </p>
                          <p className="mt-2 text-2xl font-semibold text-brand-ink">
                            {todayDoseSummary.pastDue}
                          </p>
                        </div>
                      </div>
                    </div>
                  </button>
                </div>

                <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.75rem] bg-white px-5 py-5 shadow-sm">
                  <div className="shrink-0">
                    <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                      Active Treatments
                    </p>
                  </div>

                  <div className="mt-6 min-h-0 flex-1 overflow-y-auto pr-1">
                    {dashboard?.activeTreatments?.length ? (
                      <div className="grid gap-4">
                        {dashboard.activeTreatments.map((treatment) => {
                          const treatmentSchedule =
                            activeTreatmentSchedulesByTreatment.get(treatment.id) ?? {};
                          const scheduledDays = weekDays.filter(
                            (day) => (treatmentSchedule[day.key] ?? []).length > 0,
                          );

                          return (
                            <article
                              key={treatment.id}
                              className="rounded-[1.75rem] border border-brand-primary/10 bg-brand-soft/40 px-4 py-4"
                            >
                              <div className="rounded-2xl bg-white px-4 py-4">
                                <p className="text-xl font-semibold text-brand-ink">
                                  {treatment.name}
                                </p>
                                <p className="mt-2 text-sm text-brand-ink/70">
                                  Start date: {formatDateOnly(treatment.startDate)}
                                </p>
                              </div>

                              <div className="mt-4 rounded-2xl bg-white px-4 py-4">
                                {scheduledDays.length === 0 ? (
                                  <div className="rounded-[1.5rem] border border-brand-primary/10 bg-brand-soft/40 px-4 py-5 text-center">
                                    <p className="text-sm text-brand-ink/75">
                                      No medications have been tied to this treatment yet.
                                    </p>
                                  </div>
                                ) : (
                                  <div className="overflow-x-auto rounded-[1.5rem] border border-brand-primary/10 bg-brand-soft/40 px-3 py-3">
                                    <div className="grid min-w-[18rem] grid-cols-3 gap-3 sm:min-w-[24rem] sm:grid-cols-4">
                                      {scheduledDays.map((day) => {
                                        const isCurrentDay =
                                          currentTime.getDay() ===
                                          weekDays.findIndex(
                                            (weekDay) => weekDay.key === day.key,
                                          );
                                        const buttonClass = isCurrentDay
                                          ? 'border-brand-primary/30 bg-brand-primary/10 shadow-sm'
                                          : 'border-brand-primary/10 bg-brand-soft/50 hover:border-brand-primary/30 hover:bg-brand-soft';
                                        const labelClass = isCurrentDay
                                          ? 'bg-brand-primary text-white'
                                          : 'bg-white text-brand-primary';

                                        return (
                                          <button
                                            key={`${treatment.id}-${day.key}`}
                                            type="button"
                                            onClick={() =>
                                              openTreatmentDayModal(treatment, day)
                                            }
                                            className={`flex min-h-[10rem] items-center justify-center rounded-[1.5rem] border p-3 transition ${buttonClass}`}
                                          >
                                            <div
                                              className={`flex h-16 w-full items-center justify-center rounded-2xl text-lg font-semibold uppercase tracking-[0.16em] ${labelClass}`}
                                            >
                                              {day.label}
                                            </div>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}

                                <div className="mt-4 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/treatments/${treatment.id}`)}
                                    className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-primary px-5 text-sm font-semibold text-white transition hover:bg-brand-ink"
                                  >
                                    Manage Treatment
                                  </button>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex h-full items-center justify-center text-center">
                        <div>
                          <p className="text-xl font-semibold text-brand-ink">
                            No active treatments yet.
                          </p>
                          <button
                            type="button"
                            onClick={() => navigate('/treatments')}
                            className="mt-4 inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-primary px-5 text-sm font-semibold text-white transition hover:bg-brand-ink"
                          >
                            Add +
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {isTodayModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-brand-ink/40 px-4 py-4 sm:items-center sm:justify-center">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                  Today&apos;s Medication
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
                  Review today&apos;s schedule
                </h2>
              </div>
              <button
                type="button"
                onClick={closeTodayModal}
                aria-label="Close today's medication modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-brand-primary/15 text-brand-primary transition hover:bg-brand-soft"
              >
                X
              </button>
            </div>

            <div className="mt-6 flex-1 overflow-y-auto pr-1">
              <div className="grid gap-3">
                {sortedTodayDoses.length === 0 ? (
                  <div className="rounded-2xl bg-brand-soft px-4 py-5 text-center">
                    <p className="text-sm text-brand-ink/75">
                      No medication is scheduled for today.
                    </p>
                  </div>
                ) : (
                  sortedTodayDoses.map((dose) => {
                    const taken = isDoseTaken(dose);
                    const pastDue = isDosePastDue(dose, currentTime);
                    const itemClass = taken
                      ? 'border-emerald-300 bg-emerald-100'
                      : pastDue
                        ? 'border-red-300 bg-red-100'
                        : 'border-brand-primary/10 bg-brand-soft';

                    return (
                      <label
                        key={dose.doseScheduleId}
                        className={`flex cursor-pointer items-start gap-3 rounded-2xl border px-4 py-4 ${itemClass}`}
                      >
                        <input
                          type="checkbox"
                          checked={taken}
                          disabled={updatingDoseId === dose.doseScheduleId}
                          onChange={(event) =>
                            handleDoseToggle(dose, event.target.checked)
                          }
                          className="mt-1 h-4 w-4 rounded border-brand-primary/30 text-brand-primary focus:ring-brand-primary"
                        />

                        <div className="flex-1">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <p className="text-sm font-semibold text-brand-ink">
                                {dose.medicationName}
                              </p>
                              <p className="mt-1 text-xs text-brand-ink/70">
                                {dose.medicationDosage || 'Dosage not provided'}
                              </p>
                              <p className="mt-1 text-xs text-brand-ink/70">
                                {dose.treatmentName}
                              </p>
                            </div>

                            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-primary">
                              {formatTimeLabel(dose.doseTime)}
                            </p>
                          </div>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedTreatmentDay && (
        <div className="fixed inset-0 z-50 flex items-end bg-brand-ink/40 px-4 py-4 sm:items-center sm:justify-center">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                  Day Medication
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
                  {selectedTreatmentDay.dayName}
                </h2>
                <p className="mt-2 text-sm text-brand-ink/70">
                  {selectedTreatmentDay.treatmentName}
                </p>
              </div>
              <button
                type="button"
                onClick={closeTreatmentDayModal}
                aria-label="Close treatment day medication modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-brand-primary/15 text-brand-primary transition hover:bg-brand-soft"
              >
                X
              </button>
            </div>

            <div className="mt-6 flex-1 overflow-y-auto pr-1">
              <div className="grid gap-3">
                {selectedTreatmentDay.entries.length === 0 ? (
                  <div className="rounded-2xl bg-brand-soft px-4 py-5 text-center">
                    <p className="text-sm text-brand-ink/75">
                      No medication has been scheduled for this day.
                    </p>
                  </div>
                ) : (
                  selectedTreatmentDay.entries.map((entry) => (
                    <article
                      key={entry.id}
                      className="rounded-2xl bg-brand-soft px-4 py-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-brand-ink">
                            {entry.medicationName}
                          </p>
                          <p className="mt-1 text-xs text-brand-ink/70">
                            {entry.medicationDosage || 'Dosage not provided'}
                          </p>
                          <p className="mt-1 text-xs text-brand-ink/70">
                            Dosage amount: {entry.doseUnits ?? 1}
                          </p>
                        </div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-primary">
                          {formatTimeLabel(entry.time)}
                        </p>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
