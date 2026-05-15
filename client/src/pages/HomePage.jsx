import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { clearAuthSession, getAuthSession } from '../services/auth';
import { fetchTreatments } from '../services/records';

export default function HomePage() {
  const navigate = useNavigate();
  const [treatments, setTreatments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const session = getAuthSession();
  const token = session?.token;

  useEffect(() => {
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }

    async function loadTreatments() {
      try {
        const response = await fetchTreatments();
        setTreatments(Array.isArray(response.data?.data) ? response.data.data : []);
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

    loadTreatments();
  }, [navigate, token]);
  return (
    <main className="min-h-screen bg-hero-grid px-4 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-4xl flex-col overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 shadow-glow backdrop-blur">
        <Navbar />

        <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8">
          <div className="w-full rounded-[2rem] border border-brand-primary/10 bg-gradient-to-br from-brand-soft via-white to-brand-secondary/10 p-6 text-center shadow-sm sm:p-8">
            {isLoading ? (
              <p className="text-base text-brand-ink/75">Loading treatments...</p>
            ) : errorMessage ? (
              <p className="text-base text-red-600">{errorMessage}</p>
            ) : treatments.length === 0 ? (
              <div className="flex items-center justify-between gap-4 text-left">
                <p className="text-xl font-semibold text-brand-ink">
                  No treatments have been added yet.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/treatments')}
                  className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-2xl bg-brand-primary px-5 text-sm font-semibold text-white transition hover:bg-brand-ink"
                >
                  Add +
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xl font-semibold text-brand-ink">
                  Treatments
                </p>
                <div className="grid gap-3 text-left">
                  {treatments.map((treatment) => (
                    <article
                      key={treatment.treatment_id}
                      className="rounded-2xl border border-brand-primary/10 bg-white px-4 py-4"
                    >
                      <p className="font-semibold text-brand-ink">
                        {treatment.treatment_name}
                      </p>
                      <p className="mt-1 text-sm text-brand-ink/70">
                        {treatment.treatment_status}
                      </p>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
