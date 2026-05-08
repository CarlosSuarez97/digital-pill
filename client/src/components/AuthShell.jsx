import { Link } from 'react-router-dom';

export default function AuthShell({
  eyebrow,
  title,
  description,
  children,
  footerText,
  footerLinkLabel,
  footerLinkTo,
}) {
  return (
    <main className="min-h-screen bg-hero-grid px-4 py-8 sm:px-6">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-5xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 shadow-glow backdrop-blur lg:grid-cols-[1.05fr_0.95fr]">
          <section className="flex flex-col justify-between bg-brand-primary px-6 py-8 text-white sm:px-8 sm:py-10">
            <div className="space-y-5">
              <div className="inline-flex w-fit rounded-full bg-white/15 px-4 py-1 text-sm font-medium tracking-wide">
                {eyebrow}
              </div>
              <div className="space-y-3">
                <h1 className="max-w-sm text-3xl font-semibold leading-tight sm:text-4xl">
                  {title}
                </h1>
                <p className="max-w-md text-sm leading-6 text-white/85 sm:text-base">
                  {description}
                </p>
              </div>
            </div>

            <div className="mt-10 rounded-3xl border border-white/15 bg-white/10 p-5">
              <p className="text-sm font-medium text-white/80">Digital Pill</p>
              <p className="mt-2 text-sm leading-6 text-white/80">
                Organize medicines, treatment schedules, and dose history in one
                calm, mobile-friendly space.
              </p>
            </div>
          </section>

          <section className="flex items-center px-5 py-6 sm:px-8 sm:py-8">
            <div className="w-full space-y-6">
              {children}
              <p className="text-center text-sm text-brand-ink/70">
                {footerText}{' '}
                <Link
                  className="font-semibold text-brand-primary transition hover:text-brand-secondary"
                  to={footerLinkTo}
                >
                  {footerLinkLabel}
                </Link>
              </p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
