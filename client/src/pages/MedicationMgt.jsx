import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { clearAuthSession, getAuthSession } from '../services/auth';
import {
  createMedication,
  deleteMedication,
  fetchMedications,
  updateMedication,
} from '../services/records';

const defaultForm = {
  medicineName: '',
  medicineDosage: '',
  medicineIsPrescribed: 'no',
  medicineDoctor: '',
  medicineStartDate: '',
  medicineEndDate: '',
  medicineNotes: '',
  medicineStatus: 'active',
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

function formatDateInputValue(value) {
  if (!value) {
    return '';
  }

  return String(value).slice(0, 10);
}

function getMedicationBannerClass(status) {
  return status === 'active'
    ? 'bg-emerald-100 text-emerald-700'
    : 'bg-slate-200 text-slate-700';
}

function getMedicationStatusLabel(status) {
  return status === 'active' ? 'Active' : 'Inactive';
}

function getMedicationDoctorLabel(medication) {
  return medication?.medicine_is_prescribed
    ? medication.medicine_doctor || 'Not provided'
    : 'Over the counter medication';
}

export default function MedicationMgt() {
  const navigate = useNavigate();
  const [medications, setMedications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedMedication, setSelectedMedication] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState(defaultForm);
  const session = getAuthSession();
  const token = session?.token;

  async function loadMedications() {
    try {
      const response = await fetchMedications();
      setMedications(Array.isArray(response.data?.data) ? response.data.data : []);
      setErrorMessage('');
    } catch (error) {
      const status = error.response?.status;
      const message =
        error.response?.data?.error ?? 'Unable to load medication.';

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
      navigate('/login', { replace: true });
      return;
    }

    loadMedications();
  }, [navigate, token]);

  function openAddModal() {
    setIsEditing(false);
    setForm(defaultForm);
    setIsFormModalOpen(true);
  }

  function closeFormModal() {
    setIsFormModalOpen(false);
    setForm(defaultForm);
    setIsEditing(false);
  }

  function openDetailsModal(medication) {
    setSelectedMedication(medication);
    setIsDetailsModalOpen(true);
  }

  function closeDetailsModal() {
    setIsDetailsModalOpen(false);
    setSelectedMedication(null);
  }

  function openEditModal() {
    if (!selectedMedication) {
      return;
    }

    setForm({
      medicineName: selectedMedication.medicine_name ?? '',
      medicineDosage: selectedMedication.medicine_dosage ?? '',
      medicineIsPrescribed:
        (selectedMedication.medicine_is_prescribed ??
          Boolean(selectedMedication.medicine_doctor))
          ? 'yes'
          : 'no',
      medicineDoctor: selectedMedication.medicine_doctor ?? '',
      medicineStartDate: formatDateInputValue(
        selectedMedication.medicine_start_date,
      ),
      medicineEndDate: formatDateInputValue(
        selectedMedication.medicine_end_date,
      ),
      medicineNotes: selectedMedication.medicine_notes ?? '',
      medicineStatus: selectedMedication.medicine_status ?? 'active',
    });
    setIsEditing(true);
    setIsDetailsModalOpen(false);
    setIsFormModalOpen(true);
  }

  function openDeleteModal() {
    setIsDeleteModalOpen(true);
  }

  function closeDeleteModal() {
    setIsDeleteModalOpen(false);
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({
      ...current,
      ...(name === 'medicineIsPrescribed' && value === 'no'
        ? { medicineDoctor: '' }
        : {}),
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);

    try {
      const payload = {
        medicineName: form.medicineName.trim(),
        medicineDosage: form.medicineDosage.trim(),
        medicineIsPrescribed: form.medicineIsPrescribed === 'yes',
        medicineDoctor:
          form.medicineIsPrescribed === 'yes' ? form.medicineDoctor.trim() : '',
        medicineStartDate: form.medicineStartDate || null,
        medicineEndDate: form.medicineEndDate || null,
        medicineNotes: form.medicineNotes.trim(),
        medicineStatus: form.medicineStatus,
      };

      if (isEditing && selectedMedication) {
        const response = await updateMedication(
          selectedMedication.medicine_id,
          payload,
        );
        setSelectedMedication(response.data?.data ?? null);
        toast.success('Medication updated.');
      } else {
        await createMedication(payload);
        toast.success('Medication added.');
      }

      closeFormModal();
      setIsLoading(true);
      await loadMedications();
    } catch (error) {
      const status = error.response?.status;
      const message =
        error.response?.data?.error ?? 'Unable to save medication.';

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

  async function handleDeleteMedication() {
    if (!selectedMedication) {
      return;
    }

    setIsDeleting(true);

    try {
      await deleteMedication(selectedMedication.medicine_id);
      toast.success('Medication deleted.');
      closeDeleteModal();
      closeDetailsModal();
      setIsLoading(true);
      await loadMedications();
    } catch (error) {
      const status = error.response?.status;
      const message =
        error.response?.data?.error ?? 'Unable to delete medication.';

      if (status === 401) {
        clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }

      toast.error(message);
    } finally {
      setIsDeleting(false);
    }
  }

  const filteredMedications = medications.filter((medication) => {
    const query = searchTerm.trim().toLowerCase();

    if (!query) {
      return true;
    }

    return [
      medication.medicine_name,
      medication.medicine_dosage,
      medication.medicine_doctor,
      medication.medicine_notes,
      medication.medicine_status,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(query);
  });

  return (
    <main className="min-h-screen bg-hero-grid px-4 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-4xl flex-col overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 shadow-glow backdrop-blur">
        <Navbar />

        <div className="flex flex-1 px-5 py-8 sm:px-8">
          <div className="w-full rounded-[2rem] border border-brand-primary/10 bg-gradient-to-br from-brand-soft via-white to-brand-secondary/10 p-6 shadow-sm sm:p-8">
            <div className="mb-5">
              <h1 className="text-2xl font-semibold text-brand-ink sm:text-3xl">
                My Medication
              </h1>
            </div>

            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="block flex-1">
                <span className="sr-only">Search medication</span>
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search medication"
                  className="min-h-12 w-full rounded-2xl border border-brand-primary/15 bg-white px-4 text-sm text-brand-ink outline-none transition placeholder:text-brand-ink/40 focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                />
              </label>

              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-primary px-5 text-sm font-semibold text-white transition hover:bg-brand-ink"
              >
                Add +
              </button>
            </div>

            {isLoading ? (
              <p className="text-center text-base text-brand-ink/75">
                Loading medication...
              </p>
            ) : errorMessage ? (
              <p className="text-center text-base text-red-600">
                {errorMessage}
              </p>
            ) : medications.length === 0 ? (
              <p className="text-center text-xl font-semibold text-brand-ink">
                No medication has been added yet.
              </p>
            ) : filteredMedications.length === 0 ? (
              <p className="text-center text-base text-brand-ink/75">
                No medication matches your search.
              </p>
            ) : (
              <div className="grid gap-3">
                {filteredMedications.map((medication) => (
                  <button
                    key={medication.medicine_id}
                    type="button"
                    onClick={() => openDetailsModal(medication)}
                    className="rounded-2xl border border-brand-primary/10 bg-white px-4 py-4 text-left transition hover:border-brand-primary hover:shadow-sm"
                  >
                    <p className="font-semibold text-brand-ink">
                      {medication.medicine_name}
                    </p>
                    <p className="mt-1 text-sm text-brand-ink/70">
                      {medication.medicine_dosage}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-brand-ink/40 px-4 py-4 sm:items-center sm:justify-center">
          <div className="w-full max-w-2xl rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                  {isEditing ? 'Edit Medication' : 'Add Medication'}
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
                  {isEditing
                    ? 'Update medication information'
                    : 'Enter medication information'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeFormModal}
                aria-label="Close add medication modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-brand-primary/15 text-brand-primary transition hover:bg-brand-soft"
              >
                X
              </button>
            </div>

            <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium text-brand-ink">
                  Medication name
                  <input
                    type="text"
                    name="medicineName"
                    value={form.medicineName}
                    onChange={handleChange}
                    required
                    className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                  />
                </label>

                <label className="grid gap-2 text-sm font-medium text-brand-ink">
                  Dosage
                  <input
                    type="text"
                    name="medicineDosage"
                    value={form.medicineDosage}
                    onChange={handleChange}
                    required
                    className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium text-brand-ink">
                  Status
                  <select
                    name="medicineStatus"
                    value={form.medicineStatus}
                    onChange={handleChange}
                    required
                    className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>
              </div>

              <fieldset className="grid gap-3 text-sm font-medium text-brand-ink">
                <legend>Was it prescribed by someone?</legend>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="radio"
                      name="medicineIsPrescribed"
                      value="yes"
                      checked={form.medicineIsPrescribed === 'yes'}
                      onChange={handleChange}
                    />
                    <span>Yes</span>
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="radio"
                      name="medicineIsPrescribed"
                      value="no"
                      checked={form.medicineIsPrescribed === 'no'}
                      onChange={handleChange}
                    />
                    <span>No</span>
                  </label>
                </div>
              </fieldset>

              {form.medicineIsPrescribed === 'yes' && (
                <label className="grid gap-2 text-sm font-medium text-brand-ink">
                  Enter Doctor&apos;s Name
                  <input
                    type="text"
                    name="medicineDoctor"
                    value={form.medicineDoctor}
                    onChange={handleChange}
                    required
                    className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                  />
                </label>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium text-brand-ink">
                  Start date
                  <input
                    type="date"
                    name="medicineStartDate"
                    value={form.medicineStartDate}
                    onChange={handleChange}
                    required
                    className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                  />
                </label>

                <label className="grid gap-2 text-sm font-medium text-brand-ink">
                  End date
                  <input
                    type="date"
                    name="medicineEndDate"
                    value={form.medicineEndDate}
                    onChange={handleChange}
                    className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                  />
                </label>
              </div>

              <label className="grid gap-2 text-sm font-medium text-brand-ink">
                Notes
                <textarea
                  name="medicineNotes"
                  value={form.medicineNotes}
                  onChange={handleChange}
                  rows="4"
                  className="rounded-2xl border border-brand-primary/15 px-4 py-3 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                />
              </label>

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
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-primary px-5 text-sm font-semibold text-white transition hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isSubmitting
                    ? 'Saving...'
                    : isEditing
                      ? 'Save changes'
                      : 'Save medication'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isDetailsModalOpen && selectedMedication && (
        <div className="fixed inset-0 z-50 flex items-end bg-brand-ink/40 px-4 py-4 sm:items-center sm:justify-center">
          <div className="w-full max-w-2xl rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                  Medication Details
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
                  {selectedMedication.medicine_name}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeDetailsModal}
                aria-label="Close medication details modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-brand-primary/15 text-brand-primary transition hover:bg-brand-soft"
              >
                X
              </button>
            </div>

            <div className="mt-6 grid gap-3">
              <div className="rounded-2xl bg-brand-soft px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                  Dosage
                </p>
                <p className="mt-1 text-sm text-brand-ink">
                  {selectedMedication.medicine_dosage}
                </p>
              </div>
              <div className="rounded-2xl bg-brand-soft px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                  Prescribed by
                </p>
                <p className="mt-1 text-sm text-brand-ink">
                  {getMedicationDoctorLabel(selectedMedication)}
                </p>
              </div>
              <div className="rounded-2xl bg-brand-soft px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                  Start date
                </p>
                <p className="mt-1 text-sm text-brand-ink">
                  {formatDateOnly(selectedMedication.medicine_start_date)}
                </p>
              </div>
              {selectedMedication.medicine_end_date && (
                <div className="rounded-2xl bg-brand-soft px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                    End date
                  </p>
                  <p className="mt-1 text-sm text-brand-ink">
                    {formatDateOnly(selectedMedication.medicine_end_date)}
                  </p>
                </div>
              )}
              <div className="rounded-2xl bg-brand-soft px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                  Status
                </p>
                <div className="mt-2">
                  <span
                    className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] ${getMedicationBannerClass(selectedMedication.medicine_status)}`}
                  >
                    {getMedicationStatusLabel(selectedMedication.medicine_status)}
                  </span>
                </div>
              </div>
              <div className="rounded-2xl bg-brand-soft px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                  Notes
                </p>
                <p className="mt-1 text-sm text-brand-ink">
                  {selectedMedication.medicine_notes || 'Not provided'}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={openEditModal}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={openDeleteModal}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {isDeleteModalOpen && selectedMedication && (
        <div className="fixed inset-0 z-[60] flex items-end bg-brand-ink/50 px-4 py-4 sm:items-center sm:justify-center">
          <div className="w-full max-w-lg rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-red-600">
              Confirm Delete
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
              Delete {selectedMedication.medicine_name}?
            </h2>
            <p className="mt-3 text-sm leading-6 text-brand-ink/75">
              This action cannot be undone.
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
                onClick={handleDeleteMedication}
                disabled={isDeleting}
                className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isDeleting ? 'Deleting...' : 'Delete medication'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
