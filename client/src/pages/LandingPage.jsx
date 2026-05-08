import { Link } from 'react-router-dom';
import digitalPillLogo from '../assets/Digital_Pill.svg';

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-hero-grid px-4 py-6 sm:px-6 sm:py-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-6xl items-center">
        <section className="w-full overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 shadow-glow backdrop-blur">
          <div className="grid gap-8 px-5 py-8 sm:px-8 sm:py-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-0 lg:px-12">
            <div className="flex flex-col justify-center">
              <img
                src={digitalPillLogo}
                alt="Digital Pill"
                className="w-full max-w-[17rem] sm:max-w-[19rem]"
              />
              <h1 className="mt-6 max-w-xl text-3xl font-semibold leading-tight text-brand-ink sm:text-4xl">
                Stay on top of your treatment routine with clarity.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-brand-ink/75">
                Keep track of your medication and make sure you&apos;re up to
                date with your treatment, and with your health!
              </p>
            </div>

            <div className="flex items-center justify-center lg:justify-end">
              <div className="flex w-full max-w-md flex-col gap-4 lg:max-w-sm">
                <Link
                  to="/login"
                  className="inline-flex min-h-16 items-center justify-center rounded-3xl bg-brand-primary px-6 py-4 text-lg font-semibold text-white shadow-lg shadow-brand-primary/20 transition hover:bg-brand-ink"
                >
                  Log In
                </Link>
                <Link
                  to="/signup"
                  className="inline-flex min-h-16 items-center justify-center rounded-3xl border border-brand-primary/20 bg-brand-soft px-6 py-4 text-lg font-semibold text-brand-primary transition hover:border-brand-secondary hover:text-brand-secondary"
                >
                  Sign Up
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
