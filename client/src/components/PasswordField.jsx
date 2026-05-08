import { useState } from 'react';

export default function PasswordField({
  id,
  label,
  name,
  value,
  onChange,
  autoComplete,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <label className="block space-y-2" htmlFor={id}>
      <span className="text-sm font-medium text-brand-ink">{label}</span>
      <div className="flex items-center rounded-2xl border border-brand-primary/15 bg-white px-4 shadow-sm transition focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/20">
        <input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          className="w-full rounded-2xl border-none bg-transparent py-3.5 text-sm text-brand-ink outline-none placeholder:text-brand-ink/35"
          required
        />
        <button
          type="button"
          className="ml-3 text-sm font-semibold text-brand-primary transition hover:text-brand-secondary"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
    </label>
  );
}
