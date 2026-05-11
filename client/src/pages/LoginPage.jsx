import { useState } from 'react';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import AuthShell from '../components/AuthShell';
import PasswordField from '../components/PasswordField';
import { loginUser, storeAuthSession } from '../services/auth';

export default function LoginPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    email: '',
    password: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await loginUser({
        email: form.email.trim(),
        password: form.password,
      });

      storeAuthSession(response.data.data);
      toast.success('Login successful.');
      navigate('/home');
    } catch (error) {
      const errorMessage =
        error.response?.data?.error ?? 'Unable to log in.';

      if (errorMessage === 'Invalid email or password.') {
        toast.error('The credentials entered are not valid.');
      } else {
        toast.error(errorMessage);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Log in to review your treatment routine."
      description="Access your medicine schedule, treatment history, and organizer setup from one secure place."
      footerText="Need an account?"
      footerLinkLabel="Sign up"
      footerLinkTo="/signup"
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <label
            className="block text-sm font-medium text-brand-ink"
            htmlFor="email"
          >
            Email address
          </label>
          <input
            id="email"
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
          id="password"
          label="Password"
          name="password"
          value={form.password}
          onChange={handleChange}
          autoComplete="current-password"
        />

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-2xl bg-brand-primary px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-brand-ink"
        >
          {isSubmitting ? 'Logging in...' : 'Log In'}
        </button>
      </form>
    </AuthShell>
  );
}
