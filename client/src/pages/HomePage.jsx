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
            <p className="mt-4 max-w-2xl text-base leading-7 text-brand-ink/75">
              Your treatment dashboard will appear here once the next
              functionalities are ready. For now, this page is set up as your
              home base after logging in.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
