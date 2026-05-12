import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import digitalPillLogo from '../assets/Digital_Pill.svg';
import { clearAuthSession, getAuthSession } from '../services/auth';

const menuOptions = [
  'Medicine management',
  'Treatment management',
  'Treatment history',
  'Profile settings',
];

const recentTreatments = [];

function buildDisplayName(user) {
  if (!user) {
    return 'there';
  }

  const fullName = [user.user_first_name, user.user_last_name]
    .filter(Boolean)
    .join(' ')
    .trim();

  if (fullName) {
    return fullName;
  }

  return user.user_email ?? 'there';
}

function formatStartDate(startDate) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(startDate));
}

export default function HomePage() {
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const session = getAuthSession();
  const user = session?.user ?? null;
  const displayName = buildDisplayName(user);

  useEffect(() => {
    if (!session?.token || !user) {
      navigate('/login', { replace: true });
    }
  }, [navigate, session, user]);

  function toggleMenu() {
    setIsMenuOpen((current) => !current);
  }

  function handlePlaceholderAction() {
    setIsMenuOpen(false);
  }

  function handleLogout() {
    clearAuthSession();
    navigate('/login', { replace: true });
  }

  return (
    <main className="min-h-screen bg-hero-grid px-4 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-5xl flex-col overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 shadow-glow backdrop-blur">
        <header className="relative flex items-center justify-between border-b border-brand-primary/10 px-4 py-4 sm:px-6">
          <div className="relative">
            <button
              type="button"
              onClick={toggleMenu}
              aria-expanded={isMenuOpen}
              aria-haspopup="menu"
              aria-label="Open navigation menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-brand-primary/15 bg-brand-soft text-brand-ink transition hover:border-brand-primary hover:text-brand-primary"
            >
              <span className="space-y-1.5">
                <span className="block h-0.5 w-5 bg-current" />
                <span className="block h-0.5 w-5 bg-current" />
                <span className="block h-0.5 w-5 bg-current" />
              </span>
            </button>

            {isMenuOpen && (
              <div className="absolute left-0 top-14 z-10 w-64 overflow-hidden rounded-3xl border border-brand-primary/10 bg-white shadow-xl shadow-brand-primary/10">
                <nav className="flex flex-col py-2" aria-label="Home page menu">
                  {menuOptions.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={handlePlaceholderAction}
                      className="px-5 py-3 text-left text-sm font-medium text-brand-ink transition hover:bg-brand-soft"
                    >
                      {option}
                    </button>
                  ))}
                  <div className="mx-5 my-1 border-t border-brand-primary/10" />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="px-5 py-3 text-left text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
                  >
                    Log out
                  </button>
                </nav>
              </div>
            )}
          </div>

          <img
            src={digitalPillLogo}
            alt="Digital Pill"
            className="absolute left-1/2 w-32 -translate-x-1/2 sm:w-36"
          />

          <div className="w-11" aria-hidden="true" />
        </header>

        <section className="flex flex-1 items-center px-5 py-10 sm:px-8">
          <div className="w-full rounded-[2rem] border border-brand-primary/10 bg-gradient-to-br from-brand-soft via-white to-brand-secondary/10 p-6 shadow-sm sm:p-8">
            <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
              Home
            </p>
            <h1 className="mt-4 text-3xl font-semibold text-brand-ink sm:text-4xl">
              Hello, {displayName}
            </h1>
            <div className="mt-8 rounded-[1.75rem] border border-brand-primary/10 bg-white/80 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-brand-ink sm:text-xl">
                  Recent activity
                </h2>
                <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/75">
                  Current treatments
                </span>
              </div>

              {recentTreatments.length === 0 ? (
                <p className="mt-6 text-base leading-7 text-brand-ink/75">
                  No treatments have been added yet
                </p>
              ) : (
                <div className="mt-6 space-y-4">
                  {recentTreatments.map((treatment) => (
                    <article
                      key={treatment.id}
                      className="rounded-[1.5rem] border border-brand-primary/10 bg-brand-soft/55 p-4"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="text-sm font-medium text-brand-ink/60">
                            Started on {formatStartDate(treatment.startDate)}
                          </p>
                          <h3 className="mt-2 text-lg font-semibold text-brand-ink">
                            {treatment.focus}
                          </h3>
                        </div>

                        <div className="sm:max-w-xs">
                          <p className="text-sm font-medium uppercase tracking-[0.14em] text-brand-primary/75">
                            For today
                          </p>
                          <p className="mt-2 text-base text-brand-ink/80">
                            {treatment.todayMedication}
                          </p>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
