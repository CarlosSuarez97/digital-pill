import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { clearAuthSession, getAuthSession } from '../services/auth';
import {
  createTreatment,
  fetchTreatmentMedications,
  fetchTreatments,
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

const defaultForm = {
  treatmentName: '',
  treatmentDescription: '',
  treatmentStartDate: '',
  treatmentEndDate: '',
};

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

function getTreatmentDescriptionText(description) {
  return description?.trim() || 'No description was provided';
}

function normalizeTreatment(treatment) {
  return {
    id: treatment.treatment_id,
    treatmentName: treatment.treatment_name ?? '',
    treatmentDescription: treatment.treatment_description ?? '',
    treatmentStartDate: treatment.treatment_start_date
      ? String(treatment.treatment_start_date).slice(0, 10)
      : '',
    treatmentEndDate: treatment.treatment_end_date
      ? String(treatment.treatment_end_date).slice(0, 10)
      : '',
    treatmentStatus: treatment.treatment_status ?? 'active',
  };
}

function getTreatmentBannerClass(status) {
  return status === 'active'
    ? 'bg-emerald-100 text-emerald-700'
    : 'bg-slate-200 text-slate-700';
}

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

function sortEntriesByTime(entries) {
  return [...entries].sort((first, second) => first.time.localeCompare(second.time));
}

function normalizeScheduleEntries(rows) {
  return rows.reduce((collection, row) => {
    const dayIndex = Array.isArray(row.days_of_week) ? row.days_of_week[0] : null;
    const day = weekDays[dayIndex];

    if (!day || !row.dose_time) {
      return collection;
    }

    const nextEntry = {
      id: row.dose_schedule_id,
      medicationName: row.medicine_name_snapshot ?? '',
      medicationDosage: row.dosage_snapshot ?? '',
      time: String(row.dose_time).slice(0, 5),
    };

    return {
      ...collection,
      [day.key]: sortEntriesByTime([
        ...(collection[day.key] ?? []),
        nextEntry,
      ]),
    };
  }, {});
}

export default function TreatmentManagement() {
  const navigate = useNavigate();
  const [treatments, setTreatments] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [isDayModalOpen, setIsDayModalOpen] = useState(false);
  const [selectedTreatment, setSelectedTreatment] = useState(null);
  const [selectedDayKey, setSelectedDayKey] = useState('');
  const [selectedTreatmentSchedule, setSelectedTreatmentSchedule] = useState({});
  const [isScheduleLoading, setIsScheduleLoading] = useState(false);
  const [scheduleErrorMessage, setScheduleErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const session = getAuthSession();
  const token = session?.token;

  async function loadTreatments() {
    try {
      const response = await fetchTreatments();
      const rows = Array.isArray(response.data?.data) ? response.data.data : [];
      setTreatments(rows.map(normalizeTreatment));
      setErrorMessage('');
    } catch (error) {
      const status = error.response?.status;
      const message =
        error.response?.data?.error ?? 'Unable to load treatments.';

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

  useEffect(() => {
    if (!token) {
      clearAuthSession();
      navigate('/login', { replace: true });
      return;
    }

    loadTreatments();
  }, [navigate, token]);

  function openFormModal() {
    setForm(defaultForm);
    setIsFormModalOpen(true);
  }

  function closeFormModal() {
    setIsFormModalOpen(false);
    setForm(defaultForm);
  }

  async function openDetailsModal(treatment) {
    setSelectedTreatment(treatment);
    setSelectedTreatmentSchedule({});
    setScheduleErrorMessage('');
    setIsScheduleLoading(true);
    setIsDetailsModalOpen(true);

    try {
      const response = await fetchTreatmentMedications(treatment.id);
      const rows = Array.isArray(response.data?.data) ? response.data.data : [];
      setSelectedTreatmentSchedule(normalizeScheduleEntries(rows));
    } catch (error) {
      const status = error.response?.status;
      const message =
        error.response?.data?.error ?? 'Unable to load treatment medication.';

      if (status === 401) {
        clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }

      setScheduleErrorMessage(message);
    } finally {
      setIsScheduleLoading(false);
    }
  }

  function closeDetailsModal() {
    setIsDetailsModalOpen(false);
    setIsDayModalOpen(false);
    setSelectedTreatment(null);
    setSelectedDayKey('');
    setSelectedTreatmentSchedule({});
    setScheduleErrorMessage('');
  }

  function openTreatmentInfo() {
    if (!selectedTreatment) {
      return;
    }

    setIsDetailsModalOpen(false);
    navigate(`/treatments/${selectedTreatment.id}`);
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);

    const payload = {
      treatmentName: form.treatmentName.trim(),
      treatmentDescription: form.treatmentDescription.trim(),
      treatmentStartDate: form.treatmentStartDate,
      treatmentEndDate: form.treatmentEndDate || null,
    };

    try {
      const response = await createTreatment(payload);
      const createdTreatment = normalizeTreatment(response.data?.data ?? {});
      setTreatments((current) => [createdTreatment, ...current]);
      toast.success('Treatment added.');

      closeFormModal();
    } catch (error) {
      const status = error.response?.status;
      const message = error.response?.data?.error ?? 'Unable to save treatment.';

      if (status === 401) {
        clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }

      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  const filteredTreatments = treatments.filter((treatment) => {
    const query = searchTerm.trim().toLowerCase();

    if (!query) {
      return true;
    }

    return [treatment.treatmentName, treatment.treatmentDescription]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(query);
  });

  function openDayModal(dayKey) {
    setSelectedDayKey(dayKey);
    setIsDayModalOpen(true);
  }

  function closeDayModal() {
    setIsDayModalOpen(false);
    setSelectedDayKey('');
  }

  const selectedDay = weekDays.find((day) => day.key === selectedDayKey);
  const selectedDayEntries = selectedDayKey
    ? selectedTreatmentSchedule[selectedDayKey] ?? []
    : [];
  const scheduledDays = weekDays.filter(
    (day) => (selectedTreatmentSchedule[day.key] ?? []).length > 0
  );

  return (
    <main className="min-h-screen bg-hero-grid px-4 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-4xl flex-col overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 shadow-glow backdrop-blur">
        <Navbar />

        <div className="flex min-h-0 flex-1 px-5 py-8 sm:px-8">
          <section className="flex min-h-0 w-full flex-col overflow-hidden rounded-[2rem] border border-brand-primary/10 bg-gradient-to-br from-brand-soft via-white to-brand-secondary/10 p-6 shadow-sm sm:p-8">
            <div className="mb-5">
              <h1 className="text-2xl font-semibold text-brand-ink sm:text-3xl">
                My Treatments
              </h1>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="block flex-1">
                <span className="sr-only">Search treatments</span>
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search treatment"
                  className="min-h-12 w-full rounded-2xl border border-brand-primary/15 bg-white px-4 text-sm text-brand-ink outline-none transition placeholder:text-brand-ink/40 focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                />
              </label>

              <button
                type="button"
                onClick={openFormModal}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-primary px-5 text-sm font-semibold text-white transition hover:bg-brand-ink"
              >
                Add +
              </button>
            </div>

            {isLoading ? (
              <div className="mt-20 flex items-center justify-center text-center">
                <p className="text-base text-brand-ink/75">
                  Loading treatments...
                </p>
              </div>
            ) : errorMessage ? (
              <div className="mt-20 flex items-center justify-center text-center">
                <p className="text-base text-red-600">{errorMessage}</p>
              </div>
            ) : treatments.length === 0 ? (
              <div className="mt-40 flex items-center justify-center text-center sm:mt-48">
                <p className="text-xl font-semibold text-brand-ink">
                  No treatment has been added yet.
                </p>
              </div>
            ) : filteredTreatments.length === 0 ? (
              <div className="mt-20 flex items-center justify-center text-center">
                <p className="text-base text-brand-ink/75">
                  No treatment matches your search.
                </p>
              </div>
            ) : (
              <div className="mt-8 flex-1 overflow-y-auto pr-1">
                <div className="grid gap-4 sm:grid-cols-2">
                  {filteredTreatments.map((treatment) => (
                    <article
                      key={treatment.id}
                      className="flex min-h-40 flex-col rounded-[1.75rem] border border-brand-primary/10 bg-white px-5 py-5 text-left transition hover:border-brand-primary hover:shadow-sm"
                    >
                      <p className="text-lg font-semibold text-brand-ink">
                        {treatment.treatmentName}
                      </p>
                      <p className="mt-3 text-sm text-brand-ink/75">
                        {getTreatmentDescriptionText(treatment.treatmentDescription)}
                      </p>
                      <p className="mt-3 text-sm text-brand-ink/70">
                        Start date: {formatDateOnly(treatment.treatmentStartDate)}
                      </p>
                      <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] ${getTreatmentBannerClass(treatment.treatmentStatus)}`}
                        >
                          {treatment.treatmentStatus === 'active'
                            ? 'Active'
                            : 'Inactive'}
                        </span>
                        <button
                          type="button"
                          onClick={() => openDetailsModal(treatment)}
                          className="inline-flex items-center justify-center rounded-full border border-brand-primary/15 px-3 py-2 text-xs font-semibold text-brand-primary transition hover:bg-brand-soft"
                        >
                          View Treatment Summary
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-brand-ink/40 px-4 py-4 sm:items-center sm:justify-center">
          <div className="w-full max-w-2xl rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                  Add Treatment
                </p>
                <h1 className="mt-2 text-2xl font-semibold text-brand-ink">
                  Enter treatment information
                </h1>
              </div>
              <button
                type="button"
                onClick={closeFormModal}
                aria-label="Close add treatment modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-brand-primary/15 text-brand-primary transition hover:bg-brand-soft"
              >
                X
              </button>
            </div>

            <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
              <label className="grid gap-2 text-sm font-medium text-brand-ink">
                Name
                <input
                  type="text"
                  name="treatmentName"
                  value={form.treatmentName}
                  onChange={handleChange}
                  required
                  className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                />
              </label>

              <label className="grid gap-2 text-sm font-medium text-brand-ink">
                Brief description
                <textarea
                  name="treatmentDescription"
                  value={form.treatmentDescription}
                  onChange={handleChange}
                  rows="4"
                  required
                  className="rounded-2xl border border-brand-primary/15 px-4 py-3 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium text-brand-ink">
                  Start date
                  <input
                    type="date"
                    name="treatmentStartDate"
                    value={form.treatmentStartDate}
                    onChange={handleChange}
                    required
                    className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                  />
                </label>

                <label className="grid gap-2 text-sm font-medium text-brand-ink">
                  End date
                  <input
                    type="date"
                    name="treatmentEndDate"
                    value={form.treatmentEndDate}
                    onChange={handleChange}
                    className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                  />
                </label>
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeFormModal}
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-primary px-5 text-sm font-semibold text-white transition hover:bg-brand-ink"
                >
                  {isSubmitting ? 'Saving...' : 'Save treatment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isDetailsModalOpen && selectedTreatment && (
        <div className="fixed inset-0 z-50 flex items-end bg-brand-ink/40 px-4 py-4 sm:items-center sm:justify-center">
          <div className="w-full max-w-2xl rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                  Treatment Summary
                </p>
                <h1 className="mt-2 text-2xl font-semibold text-brand-ink">
                  {selectedTreatment.treatmentName}
                </h1>
              </div>
              <button
                type="button"
                onClick={closeDetailsModal}
                aria-label="Close treatment details modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-brand-primary/15 text-brand-primary transition hover:bg-brand-soft"
              >
                X
              </button>
            </div>

            <div className="mt-6 grid gap-3">
              <div className="rounded-2xl bg-brand-soft px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                  Description
                </p>
                <p className="mt-1 text-sm text-brand-ink">
                  {getTreatmentDescriptionText(selectedTreatment.treatmentDescription)}
                </p>
              </div>
              <div className="rounded-2xl bg-brand-soft px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                  Start date
                </p>
                <p className="mt-1 text-sm text-brand-ink">
                  {formatDateOnly(selectedTreatment.treatmentStartDate)}
                </p>
              </div>
              {selectedTreatment.treatmentEndDate && (
                <div className="rounded-2xl bg-brand-soft px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                    End date
                  </p>
                  <p className="mt-1 text-sm text-brand-ink">
                    {formatDateOnly(selectedTreatment.treatmentEndDate)}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 rounded-2xl bg-brand-soft/40 px-4 py-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                    Weekly Schedule
                  </p>
                  <h2 className="mt-2 text-lg font-semibold text-brand-ink">
                    Review medication by day
                  </h2>
                </div>
                <p className="text-sm text-brand-ink/70">
                  This summary is read only. Open the full treatment to make changes.
                </p>
              </div>

              {isScheduleLoading ? (
                <p className="mt-4 text-sm text-brand-ink/75">
                  Loading schedule...
                </p>
              ) : scheduleErrorMessage ? (
                <p className="mt-4 text-sm text-red-600">{scheduleErrorMessage}</p>
              ) : (
                scheduledDays.length === 0 ? (
                  <div className="mt-4 rounded-2xl bg-white px-4 py-5 text-center">
                    <p className="text-sm text-brand-ink/75">
                      No medications have been tied to this treatment yet.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <div className="grid min-w-[18rem] grid-cols-3 gap-3 sm:min-w-[24rem] sm:grid-cols-4">
                      {scheduledDays.map((day) => (
                        <button
                          key={day.key}
                          type="button"
                          onClick={() => openDayModal(day.key)}
                          className="flex min-h-[9rem] items-center justify-center rounded-[1.5rem] border border-brand-primary/10 bg-white p-3 text-center transition hover:border-brand-primary hover:bg-brand-soft"
                        >
                          <div className="flex h-14 w-full items-center justify-center rounded-2xl bg-brand-soft text-lg font-semibold uppercase tracking-[0.16em] text-brand-primary">
                            {day.label}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )
              )}
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={openTreatmentInfo}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
              >
                See Full Treatment
              </button>
            </div>
          </div>
        </div>
      )}

      {isDayModalOpen && selectedDay && (
        <div className="fixed inset-0 z-[60] flex items-end bg-brand-ink/50 px-4 py-4 sm:items-center sm:justify-center">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                  Day Schedule
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
                  {selectedDay.key.charAt(0).toUpperCase() + selectedDay.key.slice(1)}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeDayModal}
                aria-label="Close day schedule modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-brand-primary/15 text-brand-primary transition hover:bg-brand-soft"
              >
                X
              </button>
            </div>

            <div className="mt-6 flex-1 overflow-y-auto pr-1">
              <div className="grid gap-3">
                {selectedDayEntries.length === 0 ? (
                  <div className="rounded-2xl bg-brand-soft px-4 py-5 text-center">
                    <p className="text-sm text-brand-ink/75">
                      No medication has been added for this day yet.
                    </p>
                  </div>
                ) : (
                  selectedDayEntries.map((entry) => (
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
