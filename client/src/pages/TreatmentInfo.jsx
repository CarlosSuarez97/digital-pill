import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { clearAuthSession, getAuthSession } from '../services/auth';
import {
  createTreatmentMedication,
  deleteTreatmentMedicationSchedule,
  deleteTreatment,
  fetchMedications,
  fetchTreatmentMedications,
  fetchTreatments,
  updateTreatment,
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

const defaultScheduleForm = {
  medicationId: '',
  time: '',
  doseUnits: 1,
};

const defaultEditForm = {
  treatmentDescription: '',
  treatmentStartDate: '',
  treatmentEndDate: '',
  treatmentStatus: 'active',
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

function normalizeTreatment(treatment) {
  return {
    id: treatment.treatment_id,
    treatmentName: treatment.treatment_name ?? '',
    treatmentDescription: treatment.treatment_description ?? '',
    treatmentStartDate: treatment.treatment_start_date ?? '',
    treatmentEndDate: treatment.treatment_end_date ?? '',
    treatmentStatus: treatment.treatment_status ?? 'active',
  };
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

function normalizeMedication(medication) {
  return {
    id: medication.medicine_id,
    name: medication.medicine_name ?? '',
    dosage: medication.medicine_dosage ?? '',
    doctor: medication.medicine_doctor ?? '',
    status: medication.medicine_status ?? 'active',
  };
}

function sortEntriesByTime(entries) {
  return [...entries].sort((first, second) => first.time.localeCompare(second.time));
}

function getTreatmentBannerClass(status) {
  return status === 'active'
    ? 'bg-emerald-100 text-emerald-700'
    : 'bg-slate-200 text-slate-700';
}

function isMedicationActive(status) {
  return status === 'active';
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
      medicationId: row.medicine_id,
      medicationName: row.medicine_name_snapshot ?? '',
      medicationDosage: row.dosage_snapshot ?? '',
      doseUnits: row.dose_units ?? 1,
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

export default function TreatmentInfo() {
  const navigate = useNavigate();
  const { treatmentId } = useParams();
  const [treatment, setTreatment] = useState(null);
  const [medications, setMedications] = useState([]);
  const [scheduleEntries, setScheduleEntries] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isDayModalOpen, setIsDayModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isScheduleDeleteModalOpen, setIsScheduleDeleteModalOpen] = useState(false);
  const [selectedDayKey, setSelectedDayKey] = useState('');
  const [selectedScheduleEntry, setSelectedScheduleEntry] = useState(null);
  const [medicationSearchTerm, setMedicationSearchTerm] = useState('');
  const [scheduleForm, setScheduleForm] = useState(defaultScheduleForm);
  const [editForm, setEditForm] = useState(defaultEditForm);
  const [isSavingSlot, setIsSavingSlot] = useState(false);
  const [deletingScheduleId, setDeletingScheduleId] = useState(null);
  const [isSavingTreatment, setIsSavingTreatment] = useState(false);
  const [isDeletingTreatment, setIsDeletingTreatment] = useState(false);
  const session = getAuthSession();
  const token = session?.token;

  useEffect(() => {
    if (!token) {
      clearAuthSession();
      navigate('/login', { replace: true });
      return;
    }

    async function loadTreatment() {
      try {
        const [treatmentResponse, medicationResponse, scheduleResponse] =
          await Promise.all([
            fetchTreatments(),
            fetchMedications(),
            fetchTreatmentMedications(treatmentId),
          ]);
        const rows = Array.isArray(treatmentResponse.data?.data)
          ? treatmentResponse.data.data
          : [];
        const medicationRows = Array.isArray(medicationResponse.data?.data)
          ? medicationResponse.data.data
          : [];
        const scheduleRows = Array.isArray(scheduleResponse.data?.data)
          ? scheduleResponse.data.data
          : [];
        const matchedTreatment = rows
          .map(normalizeTreatment)
          .find((item) => String(item.id) === String(treatmentId));

        if (!matchedTreatment) {
          setErrorMessage('Treatment not found.');
          setTreatment(null);
          return;
        }

        setTreatment(matchedTreatment);
        setMedications(medicationRows.map(normalizeMedication));
        setScheduleEntries(normalizeScheduleEntries(scheduleRows));
        setErrorMessage('');
      } catch (error) {
        const status = error.response?.status;
        const message =
          error.response?.data?.error ?? 'Unable to load treatment.';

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

    loadTreatment();
  }, [navigate, token, treatmentId]);

  function openScheduleModal(dayKey) {
    setSelectedDayKey(dayKey);
    setMedicationSearchTerm('');
    setScheduleForm(defaultScheduleForm);
    setIsScheduleModalOpen(true);
  }

  function closeScheduleModal() {
    setIsScheduleModalOpen(false);
    setMedicationSearchTerm('');
    setScheduleForm(defaultScheduleForm);
  }

  function openDayModal(dayKey) {
    setSelectedDayKey(dayKey);
    setIsDayModalOpen(true);
  }

  function closeDayModal() {
    setIsDayModalOpen(false);
    setSelectedDayKey('');
  }

  function openScheduleDeleteModal(entry) {
    setSelectedScheduleEntry(entry);
    setIsScheduleDeleteModalOpen(true);
  }

  function closeScheduleDeleteModal() {
    setIsScheduleDeleteModalOpen(false);
    setSelectedScheduleEntry(null);
  }

  function openDeleteModal() {
    setIsDeleteModalOpen(true);
  }

  function openEditModal() {
    if (!treatment) {
      return;
    }

    setEditForm({
      treatmentDescription: treatment.treatmentDescription ?? '',
      treatmentStartDate: treatment.treatmentStartDate
        ? String(treatment.treatmentStartDate).slice(0, 10)
        : '',
      treatmentEndDate: treatment.treatmentEndDate
        ? String(treatment.treatmentEndDate).slice(0, 10)
        : '',
      treatmentStatus: treatment.treatmentStatus ?? 'active',
    });
    setIsEditModalOpen(true);
  }

  function closeEditModal() {
    setIsEditModalOpen(false);
    setEditForm(defaultEditForm);
  }

  function closeDeleteModal() {
    setIsDeleteModalOpen(false);
  }

  function handleOpenAddMedication() {
    if (!selectedDayKey) {
      return;
    }

    setIsDayModalOpen(false);
    openScheduleModal(selectedDayKey);
  }

  function handleMedicationSearchChange(event) {
    const value = event.target.value;
    setMedicationSearchTerm(value);
    setScheduleForm((current) => ({
      ...current,
      medicationId: '',
    }));
  }

  function handleSelectMedication(medication) {
    setMedicationSearchTerm(
      medication.dosage ? `${medication.name} - ${medication.dosage}` : medication.name,
    );
    setScheduleForm((current) => ({
      ...current,
      medicationId: String(medication.id),
      doseUnits: current.doseUnits || 1,
    }));
  }

  function handleScheduleFormChange(event) {
    const { name, value } = event.target;
    setScheduleForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function handleEditFormChange(event) {
    const { name, value } = event.target;
    setEditForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function adjustDoseUnits(direction) {
    setScheduleForm((current) => ({
      ...current,
      doseUnits: Math.max(1, Number(current.doseUnits || 1) + direction),
    }));
  }

  async function handleAddScheduleEntry(event) {
    event.preventDefault();
    setIsSavingSlot(true);

    const selectedMedication = medications.find(
      (medication) => String(medication.id) === String(scheduleForm.medicationId),
    );

    if (!selectedDayKey || !selectedMedication || !scheduleForm.time) {
      setIsSavingSlot(false);
      return;
    }

    try {
      const response = await createTreatmentMedication(treatmentId, {
        medicineId: selectedMedication.id,
        doseTime: scheduleForm.time,
        dayOfWeek: weekDays.findIndex((day) => day.key === selectedDayKey),
        doseUnits: scheduleForm.doseUnits,
      });
      const savedEntry = response.data?.data;

      if (savedEntry) {
        setScheduleEntries((current) => {
          const dayEntries = current[selectedDayKey] ?? [];
          const nextEntries = sortEntriesByTime([
            ...dayEntries,
            {
              id: savedEntry.dose_schedule_id,
              medicationId: savedEntry.medicine_id,
              medicationName: savedEntry.medicine_name_snapshot ?? '',
              medicationDosage: savedEntry.dosage_snapshot ?? '',
              doseUnits: savedEntry.dose_units ?? 1,
              time: String(savedEntry.dose_time).slice(0, 5),
            },
          ]);

          return {
            ...current,
            [selectedDayKey]: nextEntries,
          };
        });
      }

      toast.success('Medication added to treatment.');
      closeScheduleModal();
    } catch (error) {
      const status = error.response?.status;
      const message =
        error.response?.data?.error ?? 'Unable to save treatment medication.';

      if (status === 401) {
        clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }

      toast.error(message);
    } finally {
      setIsSavingSlot(false);
    }
  }

  const activeMedications = medications.filter((medication) =>
    isMedicationActive(medication.status),
  );

  const filteredMedications = activeMedications.filter((medication) => {
    const query = medicationSearchTerm.trim().toLowerCase();

    if (!query) {
      return false;
    }

    return [medication.name, medication.dosage, medication.doctor, medication.status]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(query);
  });

  const selectedMedication = activeMedications.find(
    (medication) => String(medication.id) === String(scheduleForm.medicationId),
  );
  const showMedicationResults =
    medicationSearchTerm.trim() && !selectedMedication;

  const selectedDay = weekDays.find((day) => day.key === selectedDayKey);
  const selectedDayEntries = selectedDayKey
    ? scheduleEntries[selectedDayKey] ?? []
    : [];

  async function handleDeleteTreatment() {
    if (!treatment) {
      return;
    }

    setIsDeletingTreatment(true);

    try {
      await deleteTreatment(treatment.id);
      toast.success('Treatment deleted.');
      navigate('/treatments', { replace: true });
    } catch (error) {
      const status = error.response?.status;
      const message =
        error.response?.data?.error ?? 'Unable to delete treatment.';

      if (status === 401) {
        clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }

      toast.error(message);
    } finally {
      setIsDeletingTreatment(false);
    }
  }

  async function handleDeleteScheduleEntry() {
    if (!selectedDayKey || !selectedScheduleEntry) {
      return;
    }

    const scheduleId = selectedScheduleEntry.id;
    setDeletingScheduleId(scheduleId);

    try {
      await deleteTreatmentMedicationSchedule(treatmentId, scheduleId);
      setScheduleEntries((current) => ({
        ...current,
        [selectedDayKey]: (current[selectedDayKey] ?? []).filter(
          (entry) => entry.id !== scheduleId,
        ),
      }));
      toast.success('Medication removed from this day.');
      closeScheduleDeleteModal();
    } catch (error) {
      const status = error.response?.status;
      const message =
        error.response?.data?.error ?? 'Unable to delete scheduled medication.';

      if (status === 401) {
        clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }

      toast.error(message);
    } finally {
      setDeletingScheduleId(null);
    }
  }

  async function handleSaveTreatment(event) {
    event.preventDefault();

    if (!treatment) {
      return;
    }

    setIsSavingTreatment(true);

    try {
      const response = await updateTreatment(treatment.id, {
        treatmentDescription: editForm.treatmentDescription,
        treatmentStartDate: editForm.treatmentStartDate,
        treatmentEndDate: editForm.treatmentEndDate || null,
        treatmentStatus: editForm.treatmentStatus,
      });
      const updatedTreatment = normalizeTreatment(response.data?.data ?? {});

      setTreatment(updatedTreatment);
      toast.success('Treatment updated.');
      closeEditModal();
    } catch (error) {
      const status = error.response?.status;
      const message =
        error.response?.data?.error ?? 'Unable to update treatment.';

      if (status === 401) {
        clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }

      toast.error(message);
    } finally {
      setIsSavingTreatment(false);
    }
  }

  return (
    <main className="min-h-screen bg-hero-grid px-4 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-5xl flex-col overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 shadow-glow backdrop-blur">
        <Navbar />

        <div className="flex min-h-0 flex-1 px-5 py-8 sm:px-8">
          <section className="flex min-h-0 w-full flex-col overflow-hidden rounded-[2rem] border border-brand-primary/10 bg-gradient-to-br from-brand-soft via-white to-brand-secondary/10 p-6 shadow-sm sm:p-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                  Treatment Info
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
                  {isLoading
                    ? 'Loading treatment...'
                    : treatment?.treatmentName || 'Treatment'}
                </h2>
              </div>

              <div className="flex flex-col gap-3 sm:items-end">
                <button
                  type="button"
                  onClick={() => navigate('/treatments')}
                  className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft sm:w-56"
                >
                  Return to Dashboard
                </button>
                {!isLoading && !errorMessage && treatment && (
                  <button
                    type="button"
                    onClick={openEditModal}
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft sm:w-56"
                  >
                    Edit Treatment&apos;s Info
                  </button>
                )}
                {!isLoading && !errorMessage && treatment && (
                  <button
                    type="button"
                    onClick={openDeleteModal}
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-2xl bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700 sm:w-56"
                  >
                    Delete treatment
                  </button>
                )}
              </div>
            </div>

            {isLoading ? (
              <div className="mt-12 rounded-[1.75rem] bg-white px-5 py-6 text-center">
                <p className="text-base text-brand-ink/75">Loading treatment...</p>
              </div>
            ) : errorMessage ? (
              <div className="mt-12 rounded-[1.75rem] bg-white px-5 py-6 text-center">
                <p className="text-base text-red-600">{errorMessage}</p>
              </div>
            ) : (
              <div className="mt-8 flex min-h-0 flex-1 flex-col gap-6 overflow-hidden">
                <div className="grid min-h-0 shrink-0 gap-4 lg:grid-cols-2">
                  <div className="max-h-56 overflow-y-auto rounded-[1.75rem] bg-white px-5 py-5">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                      Description
                    </p>
                    <p className="mt-3 text-sm leading-6 text-brand-ink">
                      {treatment?.treatmentDescription || 'Not provided'}
                    </p>
                  </div>

                  <div className="max-h-56 overflow-y-auto rounded-[1.75rem] bg-white px-5 py-5">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                      Timeline
                    </p>
                    <p className="mt-3 text-sm text-brand-ink">
                      <span className="font-semibold">Start date:</span>{' '}
                      {formatDateOnly(treatment?.treatmentStartDate)}
                    </p>
                    <p className="mt-2 text-sm text-brand-ink">
                      <span className="font-semibold">End date:</span>{' '}
                      {formatDateOnly(treatment?.treatmentEndDate)}
                    </p>
                    <div className="mt-3 flex items-center gap-3">
                      <p className="text-sm text-brand-ink">
                        <span className="font-semibold">Status:</span>
                      </p>
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] ${getTreatmentBannerClass(treatment?.treatmentStatus)}`}
                      >
                        {treatment?.treatmentStatus === 'active'
                          ? 'Active'
                          : 'Inactive'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.75rem] bg-white px-4 py-5 sm:px-5">
                  <div className="shrink-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                      Weekly Schedule
                    </p>
                    <h2 className="mt-2 text-lg font-semibold text-brand-ink">
                      Review your daily medication
                    </h2>
                    <p className="mt-2 text-sm text-brand-ink/70">
                      Click on a day to build your treatment for it.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3 text-xs font-medium text-brand-ink/75">
                      <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5">
                        <span className="h-3 w-3 rounded-full bg-emerald-500" />
                        Medication added
                      </div>
                      <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1.5">
                        <span className="h-3 w-3 rounded-full bg-slate-400" />
                        No medication added
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 min-h-0 flex-1 overflow-auto">
                    <div className="overflow-x-auto">
                      <div className="grid min-w-[56rem] grid-cols-7 gap-3">
                        {weekDays.map((day) => {
                          const hasMedication = (scheduleEntries[day.key] ?? []).length > 0;
                          const buttonClass = hasMedication
                            ? 'border-emerald-200 bg-emerald-50 hover:border-emerald-300 hover:bg-emerald-100'
                            : 'border-slate-200 bg-slate-100 hover:border-slate-300 hover:bg-slate-200';
                          const labelClass = hasMedication
                            ? 'bg-emerald-500 text-white'
                            : 'bg-slate-300 text-slate-700';

                          return (
                            <button
                              key={day.key}
                              type="button"
                              onClick={() => openDayModal(day.key)}
                              className={`flex min-h-[14rem] items-center justify-center rounded-[1.5rem] border p-3 text-center transition ${buttonClass}`}
                            >
                              <div className={`flex h-16 w-full items-center justify-center rounded-2xl text-xl font-semibold uppercase tracking-[0.16em] ${labelClass}`}>
                                {day.label}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {isScheduleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-brand-ink/40 px-4 py-4 sm:items-center sm:justify-center">
          <div className="w-full max-w-2xl rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                  Add Medication Slot
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
                  Choose medication and time
                </h2>
              </div>
              <button
                type="button"
                onClick={closeScheduleModal}
                aria-label="Close add medication slot modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-brand-primary/15 text-brand-primary transition hover:bg-brand-soft"
              >
                X
              </button>
            </div>

            <form className="mt-6 grid gap-4" onSubmit={handleAddScheduleEntry}>
              <div className="grid gap-2 text-sm font-medium text-brand-ink">
                <span>Search medication</span>
                <div className="relative">
                  <input
                    type="search"
                    value={medicationSearchTerm}
                    onChange={handleMedicationSearchChange}
                    placeholder="Search medication"
                    className="min-h-12 w-full rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                  />

                  {showMedicationResults && (
                    <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-10 overflow-hidden rounded-2xl border border-brand-primary/15 bg-white shadow-lg">
                      {filteredMedications.length > 0 ? (
                        <div className="max-h-64 overflow-y-auto p-2">
                          {filteredMedications.map((medication) => (
                            <button
                              key={medication.id}
                              type="button"
                              onClick={() => handleSelectMedication(medication)}
                              className="w-full rounded-xl px-3 py-3 text-left transition hover:bg-brand-soft"
                            >
                              <p className="text-sm font-semibold text-brand-ink">
                                {medication.name}
                              </p>
                              <p className="mt-1 text-xs text-brand-ink/70">
                                {medication.dosage || 'Dosage not provided'}
                              </p>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="px-4 py-3 text-sm text-brand-ink/70">
                          No active medication matches your search.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {selectedMedication ? (
                <div className="flex items-center justify-between gap-4 rounded-2xl bg-brand-soft px-4 py-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                      Selected medication
                    </p>
                    <p className="mt-1 text-sm font-semibold text-brand-ink">
                      {selectedMedication.name}
                    </p>
                    <p className="mt-1 text-xs text-brand-ink/70">
                      {selectedMedication.dosage || 'Dosage not provided'}
                    </p>
                  </div>

                  <div className="shrink-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                      Units
                    </p>
                    <div className="mt-2 inline-flex items-center gap-3 rounded-full border border-brand-primary/15 bg-white px-3 py-2">
                      <button
                        type="button"
                        onClick={() => adjustDoseUnits(-1)}
                        disabled={Number(scheduleForm.doseUnits) <= 1}
                        aria-label="Decrease units"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-2xl font-semibold leading-none text-brand-primary transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        -
                      </button>
                      <span className="min-w-8 text-center text-base font-semibold text-brand-ink">
                        {scheduleForm.doseUnits || 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustDoseUnits(1)}
                        aria-label="Increase units"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-2xl font-semibold leading-none text-brand-primary transition hover:bg-brand-soft"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              <label className="grid gap-2 text-sm font-medium text-brand-ink">
                Time
                <input
                  type="time"
                  name="time"
                  value={scheduleForm.time}
                  onChange={handleScheduleFormChange}
                  required
                  className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                />
              </label>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeScheduleModal}
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSlot || !selectedMedication}
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-primary px-5 text-sm font-semibold text-white transition hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isSavingSlot ? 'Saving...' : 'Save slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isEditModalOpen && (
        <div className="fixed inset-0 z-[55] flex items-end bg-brand-ink/40 px-4 py-4 sm:items-center sm:justify-center">
          <div className="w-full max-w-2xl rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                  Edit Treatment
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
                  Update treatment information
                </h2>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                aria-label="Close edit treatment modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-brand-primary/15 text-brand-primary transition hover:bg-brand-soft"
              >
                X
              </button>
            </div>

            <form className="mt-6 grid gap-4" onSubmit={handleSaveTreatment}>
              <label className="grid gap-2 text-sm font-medium text-brand-ink">
                Description
                <textarea
                  name="treatmentDescription"
                  value={editForm.treatmentDescription}
                  onChange={handleEditFormChange}
                  rows={4}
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
                    value={editForm.treatmentStartDate}
                    onChange={handleEditFormChange}
                    required
                    className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                  />
                </label>

                <label className="grid gap-2 text-sm font-medium text-brand-ink">
                  End date
                  <input
                    type="date"
                    name="treatmentEndDate"
                    value={editForm.treatmentEndDate}
                    onChange={handleEditFormChange}
                    className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                  />
                </label>
              </div>

              <label className="grid gap-2 text-sm font-medium text-brand-ink">
                Status
                <select
                  name="treatmentStatus"
                  value={editForm.treatmentStatus}
                  onChange={handleEditFormChange}
                  required
                  className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingTreatment}
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-primary px-5 text-sm font-semibold text-white transition hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isSavingTreatment ? 'Saving...' : 'Save treatment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isDayModalOpen && selectedDay && (
        <div className="fixed inset-0 z-50 flex items-end bg-brand-ink/40 px-4 py-4 sm:items-center sm:justify-center">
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
                          <p className="mt-1 text-xs text-brand-ink/70">
                            Dosage amount: {entry.doseUnits ?? 1}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-3">
                          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-primary">
                            {formatTimeLabel(entry.time)}
                          </p>
                          <button
                            type="button"
                            onClick={() => openScheduleDeleteModal(entry)}
                            disabled={deletingScheduleId === entry.id}
                            className="inline-flex min-h-10 items-center justify-center rounded-2xl bg-red-600 px-4 text-xs font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
                          >
                            {deletingScheduleId === entry.id
                              ? 'Deleting...'
                              : 'Delete'}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={handleOpenAddMedication}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-primary px-5 text-sm font-semibold text-white transition hover:bg-brand-ink"
              >
                Add Medication
              </button>
            </div>
          </div>
        </div>
      )}

      {isScheduleDeleteModalOpen && selectedScheduleEntry && (
        <div className="fixed inset-0 z-[60] flex items-end bg-brand-ink/50 px-4 py-4 sm:items-center sm:justify-center">
          <div className="w-full max-w-lg rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-red-600">
              Confirm Delete
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
              Remove this medication?
            </h2>
            <p className="mt-3 text-sm leading-6 text-brand-ink/75">
              Are you sure you want to remove this medication? You'll have to add
              it back manually.
            </p>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeScheduleDeleteModal}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteScheduleEntry}
                disabled={deletingScheduleId === selectedScheduleEntry.id}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {deletingScheduleId === selectedScheduleEntry.id
                  ? 'Deleting...'
                  : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-end bg-brand-ink/50 px-4 py-4 sm:items-center sm:justify-center">
          <div className="w-full max-w-lg rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-red-600">
              Confirm Delete
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
              Delete this treatment?
            </h2>
            <p className="mt-3 text-sm leading-6 text-brand-ink/75">
              Are you sure you want to delete this treatment? All information will
              be lost. This action cannot be undone.
            </p>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeDeleteModal}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteTreatment}
                disabled={isDeletingTreatment}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isDeletingTreatment ? 'Deleting...' : 'Delete treatment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
