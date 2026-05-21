import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import digitalPillLogo from '../assets/Digital_Pill.svg';
import { clearAuthSession } from '../services/auth';

const menuItems = [
  {
    label: 'Home page',
    path: '/home',
  },
  {
    label: 'Medication management',
    path: '/medications',
  },
  {
    label: 'Treatment management',
    path: '/treatments',
  },
  {
    label: 'Profile settings',
    path: '/profile',
  },
];

export default function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  function closeMenu() {
    setIsMenuOpen(false);
  }

  function toggleMenu() {
    setIsMenuOpen((current) => !current);
  }

  function handleItemClick(path) {
    closeMenu();

    if (!path || location.pathname === path) {
      return;
    }

    navigate(path);
  }

  function handleLogout() {
    clearAuthSession();
    closeMenu();
    navigate('/login', { replace: true });
  }

  return (
    <>
      <header className="relative flex min-h-[5.25rem] items-center justify-between border-b border-brand-primary/10 px-4 py-4 sm:px-6">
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

        <img
          src={digitalPillLogo}
          alt="Digital Pill"
          className="pointer-events-none absolute left-1/2 top-1/2 h-10 w-auto max-w-[10rem] -translate-x-1/2 -translate-y-1/2 object-contain sm:h-11 sm:max-w-[11rem]"
        />

        <div className="w-11" aria-hidden="true" />
      </header>

      {isMenuOpen && (
        <div className="fixed inset-0 z-40 bg-brand-ink/30" onClick={closeMenu}>
          <aside
            className="h-full w-[18rem] max-w-[85vw] rounded-r-[2rem] border-r border-brand-primary/10 bg-white px-4 py-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                Menu
              </p>
              <button
                type="button"
                onClick={closeMenu}
                aria-label="Close navigation menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-brand-primary/15 text-brand-primary transition hover:bg-brand-soft"
              >
                X
              </button>
            </div>

            <nav className="mt-6 flex flex-col gap-2" aria-label="Application navigation">
              {menuItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleItemClick(item.path)}
                  className={`rounded-2xl px-4 py-3 text-left text-sm font-medium transition ${
                    item.path && location.pathname === item.path
                      ? 'bg-brand-soft text-brand-primary'
                      : 'text-brand-ink hover:bg-brand-soft'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="my-4 border-t border-brand-primary/10" />

            <button
              type="button"
              onClick={handleLogout}
              className="w-full rounded-2xl px-4 py-3 text-left text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
            >
              Log out
            </button>
          </aside>
        </div>
      )}
    </>
  );
}
