import { useState } from 'react';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import AuthShell from '../components/AuthShell';
import PasswordField from '../components/PasswordField';
import { signupUser } from '../services/auth';

export default function SignupPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (form.password !== form.confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);

    try {
      await signupUser({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        password: form.password,
      });

      toast.success('Account created successfully. Please log in.');
      setForm({
        firstName: '',
        lastName: '',
        email: '',
        password: '',
        confirmPassword: '',
      });
      navigate('/login');
    } catch (error) {
      const errorMessage =
        error.response?.data?.error ?? 'Unable to create account.';

      if (errorMessage === 'An account with this email already exists.') {
        toast.error('A user with this email already exists.');
      } else {
        toast.error(errorMessage);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Create your account"
      title="Set up Digital Pill for your medication tracking."
      description="Create a secure account to start organizing medicines, treatment schedules, and pill organizer routines."
      footerText="Already have an account?"
      footerLinkLabel="Log in"
      footerLinkTo="/login"
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label
              className="block text-sm font-medium text-brand-ink"
              htmlFor="firstName"
            >
              First name
            </label>
            <input
              id="firstName"
              name="firstName"
              type="text"
              value={form.firstName}
              onChange={handleChange}
              autoComplete="given-name"
              required
              className="w-full rounded-2xl border border-brand-primary/15 bg-white px-4 py-3.5 text-sm text-brand-ink shadow-sm outline-none transition placeholder:text-brand-ink/35 focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
              placeholder="Alex"
            />
          </div>

          <div className="space-y-2">
            <label
              className="block text-sm font-medium text-brand-ink"
              htmlFor="lastName"
            >
              Last name
            </label>
            <input
              id="lastName"
              name="lastName"
              type="text"
              value={form.lastName}
              onChange={handleChange}
              autoComplete="family-name"
              required
              className="w-full rounded-2xl border border-brand-primary/15 bg-white px-4 py-3.5 text-sm text-brand-ink shadow-sm outline-none transition placeholder:text-brand-ink/35 focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
              placeholder="Rivera"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label
            className="block text-sm font-medium text-brand-ink"
            htmlFor="signupEmail"
          >
            Email address
          </label>
          <input
            id="signupEmail"
            name="email"
            type="email"
            value={form.email}
            onChange={handleChange}
            autoComplete="email"
            required
            className="w-full rounded-2xl border border-brand-primary/15 bg-white px-4 py-3.5 text-sm text-brand-ink shadow-sm outline-none transition placeholder:text-brand-ink/35 focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20"
            placeholder="name@example.com"
          />
        </div>

        <PasswordField
          id="signupPassword"
          label="Password"
          name="password"
          value={form.password}
          onChange={handleChange}
          autoComplete="new-password"
        />

        <PasswordField
          id="confirmPassword"
          label="Confirm password"
          name="confirmPassword"
          value={form.confirmPassword}
          onChange={handleChange}
          autoComplete="new-password"
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-2xl bg-brand-primary px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-brand-ink"
        >
          {isSubmitting ? 'Creating account...' : 'Sign Up'}
        </button>
      </form>
    </AuthShell>
  );
}
