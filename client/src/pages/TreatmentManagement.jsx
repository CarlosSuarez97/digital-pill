import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import { clearAuthSession, getAuthSession } from '../services/auth';

export default function TreatmentManagement() {
  const navigate = useNavigate();
  const session = getAuthSession();
  const token = session?.token;

  useEffect(() => {
    if (!token) {
      clearAuthSession();
      navigate('/login', { replace: true });
    }
  }, [navigate, token]);

  return (
    <main className="min-h-screen bg-hero-grid px-4 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-4xl flex-col overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 shadow-glow backdrop-blur">
        <Navbar />

        <div className="flex flex-1 px-5 py-8 sm:px-8">
          <section className="w-full rounded-[2rem] border border-brand-primary/10 bg-gradient-to-br from-brand-soft via-white to-brand-secondary/10 p-6 shadow-sm sm:p-8">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
              Treatment Management
            </p>
            <h1 className="mt-2 text-2xl font-semibold text-brand-ink">
              Manage your treatments
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-brand-ink/75">
              This page is ready for treatment management actions. You can use it
              as the destination for adding and organizing treatment records.
            </p>

            <div className="mt-8 rounded-[1.75rem] border border-dashed border-brand-primary/20 bg-white/80 px-5 py-6">
              <p className="text-base font-medium text-brand-ink">
                No treatment tools have been added here yet.
              </p>
              <p className="mt-2 text-sm leading-6 text-brand-ink/70">
                Add treatment creation and editing controls here when you are
                ready to build out the full workflow.
              </p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
