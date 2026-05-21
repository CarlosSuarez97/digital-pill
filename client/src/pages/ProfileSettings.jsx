import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import PasswordField from '../components/PasswordField';
import {
  clearAuthSession,
  deleteProfile,
  fetchProfile,
  getAuthSession,
  updateProfile,
  updateProfilePassword,
  updateStoredAuthUser,
  verifyCurrentPassword,
} from '../services/auth';

const defaultProfileForm = {
  firstName: '',
  lastName: '',
  email: '',
};

const defaultPasswordForm = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};

export default function ProfileSettings() {
  const navigate = useNavigate();
  const session = getAuthSession();
  const token = session?.token;
  const [profileForm, setProfileForm] = useState(defaultProfileForm);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState(defaultPasswordForm);
  const [isCurrentPasswordVerified, setIsCurrentPasswordVerified] = useState(false);
  const [isVerifyingPassword, setIsVerifyingPassword] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteStep, setDeleteStep] = useState('confirm');
  const [deletePassword, setDeletePassword] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  useEffect(() => {
    if (!token) {
      clearAuthSession();
      navigate('/login', { replace: true });
      return;
    }

    async function loadProfile() {
      try {
        const response = await fetchProfile();
        const user = response.data?.data ?? {};

        setProfileForm({
          firstName: user.firstName ?? '',
          lastName: user.lastName ?? '',
          email: user.email ?? '',
        });
        setErrorMessage('');
      } catch (error) {
        const status = error.response?.status;
        const message = error.response?.data?.error ?? 'Unable to load profile.';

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

    loadProfile();
  }, [navigate, token]);

  function handleProfileChange(event) {
    const { name, value } = event.target;
    setProfileForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function handlePasswordChange(event) {
    const { name, value } = event.target;
    setPasswordForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function openPasswordModal() {
    setPasswordForm(defaultPasswordForm);
    setIsCurrentPasswordVerified(false);
    setIsPasswordModalOpen(true);
  }

  function closePasswordModal() {
    setPasswordForm(defaultPasswordForm);
    setIsCurrentPasswordVerified(false);
    setIsPasswordModalOpen(false);
  }

  function openDeleteModal() {
    setDeleteStep('confirm');
    setDeletePassword('');
    setIsDeleteModalOpen(true);
  }

  function closeDeleteModal() {
    setDeleteStep('confirm');
    setDeletePassword('');
    setIsDeleteModalOpen(false);
  }

  async function handleSaveProfile(event) {
    event.preventDefault();
    setIsSavingProfile(true);

    try {
      const response = await updateProfile({
        firstName: profileForm.firstName.trim(),
        lastName: profileForm.lastName.trim(),
        email: profileForm.email.trim(),
      });
      const updatedUser = response.data?.data ?? {};

      updateStoredAuthUser(updatedUser);
      setProfileForm({
        firstName: updatedUser.firstName ?? '',
        lastName: updatedUser.lastName ?? '',
        email: updatedUser.email ?? '',
      });
      toast.success('Profile updated.');
    } catch (error) {
      const status = error.response?.status;
      const message = error.response?.data?.error ?? 'Unable to update profile.';

      if (status === 401) {
        clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }

      toast.error(message);
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handleVerifyCurrentPassword(event) {
    event.preventDefault();
    setIsVerifyingPassword(true);

    try {
      await verifyCurrentPassword({
        currentPassword: passwordForm.currentPassword,
      });
      setIsCurrentPasswordVerified(true);
      toast.success('Current password confirmed.');
    } catch (error) {
      const status = error.response?.status;
      const message = error.response?.data?.error ?? 'Unable to verify password.';

      if (status === 401 && message === 'Invalid or expired token.') {
        clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }

      toast.error(message);
    } finally {
      setIsVerifyingPassword(false);
    }
  }

  async function handleSavePassword(event) {
    event.preventDefault();

    if (!isCurrentPasswordVerified) {
      return;
    }

    if (passwordForm.newPassword.length < 8) {
      toast.error('New password must be at least 8 characters long.');
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('New password confirmation does not match.');
      return;
    }

    setIsSavingPassword(true);

    try {
      await updateProfilePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      toast.success('Password updated.');
      closePasswordModal();
    } catch (error) {
      const status = error.response?.status;
      const message = error.response?.data?.error ?? 'Unable to update password.';

      if (status === 401 && message === 'Invalid or expired token.') {
        clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }

      toast.error(message);
    } finally {
      setIsSavingPassword(false);
    }
  }

  async function handleDeleteAccount() {
    setIsDeletingAccount(true);

    try {
      await deleteProfile({
        password: deletePassword,
      });
      clearAuthSession();
      navigate('/', { replace: true });
    } catch (error) {
      const status = error.response?.status;
      const message = error.response?.data?.error ?? 'Unable to delete account.';

      if (status === 401 && message === 'Invalid or expired token.') {
        clearAuthSession();
        navigate('/login', { replace: true });
        return;
      }

      toast.error(message);
    } finally {
      setIsDeletingAccount(false);
    }
  }

  return (
    <main className="min-h-screen bg-hero-grid px-4 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-4xl flex-col overflow-hidden rounded-[2rem] border border-white/70 bg-white/90 shadow-glow backdrop-blur">
        <Navbar />

        <div className="flex min-h-0 flex-1 px-5 py-8 sm:px-8">
          <section className="flex min-h-0 w-full flex-col overflow-hidden rounded-[2rem] border border-brand-primary/10 bg-gradient-to-br from-brand-soft via-white to-brand-secondary/10 p-6 shadow-sm sm:p-8">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                Profile Settings
              </p>
              <h1 className="mt-2 text-2xl font-semibold text-brand-ink sm:text-3xl">
                Manage your account
              </h1>
            </div>

            {isLoading ? (
              <div className="mt-12 rounded-[1.75rem] bg-white px-5 py-6 text-center">
                <p className="text-base text-brand-ink/75">Loading profile...</p>
              </div>
            ) : errorMessage ? (
              <div className="mt-12 rounded-[1.75rem] bg-white px-5 py-6 text-center">
                <p className="text-base text-red-600">{errorMessage}</p>
              </div>
            ) : (
              <div className="mt-8 grid gap-6">
                <form
                  onSubmit={handleSaveProfile}
                  className="rounded-[1.75rem] bg-white px-5 py-5 shadow-sm"
                >
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                    Personal Info
                  </p>

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-2 text-sm font-medium text-brand-ink">
                      First name
                      <input
                        type="text"
                        name="firstName"
                        value={profileForm.firstName}
                        onChange={handleProfileChange}
                        required
                        className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                      />
                    </label>

                    <label className="grid gap-2 text-sm font-medium text-brand-ink">
                      Last name
                      <input
                        type="text"
                        name="lastName"
                        value={profileForm.lastName}
                        onChange={handleProfileChange}
                        required
                        className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                      />
                    </label>

                    <label className="grid gap-2 text-sm font-medium text-brand-ink">
                      Email
                      <input
                        type="email"
                        name="email"
                        value={profileForm.email}
                        onChange={handleProfileChange}
                        required
                        className="min-h-12 rounded-2xl border border-brand-primary/15 px-4 text-brand-ink outline-none transition focus:border-brand-primary focus:ring-4 focus:ring-brand-primary/10"
                      />
                    </label>
                  </div>

                  <div className="mt-6 flex justify-end">
                    <button
                      type="submit"
                      disabled={isSavingProfile}
                      className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-primary px-5 text-sm font-semibold text-white transition hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {isSavingProfile ? 'Saving...' : 'Save changes'}
                    </button>
                  </div>
                </form>

                <div className="rounded-[1.75rem] bg-white px-5 py-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-primary/70">
                    Password
                  </p>
                  <p className="mt-3 text-sm text-brand-ink/75">
                    Change your password after confirming your current one.
                  </p>

                  <div className="mt-6 flex justify-end">
                    <button
                      type="button"
                      onClick={openPasswordModal}
                      className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
                    >
                      Change password
                    </button>
                  </div>
                </div>

                <div className="rounded-[1.75rem] border border-red-200 bg-red-50 px-5 py-5 shadow-sm">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-red-600">
                    Delete Account
                  </p>
                  <p className="mt-3 text-sm leading-6 text-brand-ink/75">
                    Permanently remove your account and all of its treatment and
                    medication history.
                  </p>

                  <div className="mt-6 flex justify-end">
                    <button
                      type="button"
                      onClick={openDeleteModal}
                      className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700"
                    >
                      Delete Account
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-brand-ink/40 px-4 py-4 sm:items-center sm:justify-center">
          <div className="w-full max-w-2xl rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-primary/75">
                  Change Password
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
                  Confirm your current password
                </h2>
              </div>
              <button
                type="button"
                onClick={closePasswordModal}
                aria-label="Close change password modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-brand-primary/15 text-brand-primary transition hover:bg-brand-soft"
              >
                X
              </button>
            </div>

            <form
              className="mt-6 grid gap-4"
              onSubmit={isCurrentPasswordVerified ? handleSavePassword : handleVerifyCurrentPassword}
            >
              <PasswordField
                id="currentPassword"
                name="currentPassword"
                label="Current password"
                value={passwordForm.currentPassword}
                onChange={handlePasswordChange}
                autoComplete="current-password"
              />

              {isCurrentPasswordVerified && (
                <>
                  <div className="rounded-2xl bg-emerald-50 px-4 py-3">
                    <p className="text-sm text-emerald-700">
                      Enter your new password.
                    </p>
                  </div>

                  <PasswordField
                    id="newPassword"
                    name="newPassword"
                    label="New password"
                    value={passwordForm.newPassword}
                    onChange={handlePasswordChange}
                    autoComplete="new-password"
                  />

                  <PasswordField
                    id="confirmPassword"
                    name="confirmPassword"
                    label="Confirm new password"
                    value={passwordForm.confirmPassword}
                    onChange={handlePasswordChange}
                    autoComplete="new-password"
                  />
                </>
              )}

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closePasswordModal}
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isVerifyingPassword || isSavingPassword}
                  className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-primary px-5 text-sm font-semibold text-white transition hover:bg-brand-ink disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isCurrentPasswordVerified
                    ? isSavingPassword
                      ? 'Saving...'
                      : 'Update password'
                    : isVerifyingPassword
                      ? 'Confirming...'
                      : 'Confirm password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-end bg-brand-ink/50 px-4 py-4 sm:items-center sm:justify-center">
          <div className="w-full max-w-lg rounded-[2rem] bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-red-600">
                  Delete Account
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-brand-ink">
                  {deleteStep === 'confirm' ? 'Confirm account deletion' : 'Enter your password'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeDeleteModal}
                aria-label="Close delete account modal"
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-brand-primary/15 text-brand-primary transition hover:bg-brand-soft"
              >
                X
              </button>
            </div>

            {deleteStep === 'confirm' ? (
              <>
                <p className="mt-4 text-sm leading-6 text-brand-ink/75">
                  Are you sure you want to delete your account? All treatments and
                  medication history will be permanently lost. This action cannot be
                  undone.
                </p>

                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeDeleteModal}
                    className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteStep('password')}
                    className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700"
                  >
                    Continue
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="mt-4 text-sm leading-6 text-brand-ink/75">
                  Confirm this action by entering your password.
                </p>

                <div className="mt-6">
                  <PasswordField
                    id="deleteAccountPassword"
                    name="deleteAccountPassword"
                    label="Password"
                    value={deletePassword}
                    onChange={(event) => setDeletePassword(event.target.value)}
                    autoComplete="current-password"
                  />
                </div>

                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeDeleteModal}
                    className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-brand-primary/15 px-5 text-sm font-semibold text-brand-primary transition hover:bg-brand-soft"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteAccount}
                    disabled={isDeletingAccount}
                    className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {isDeletingAccount ? 'Deleting...' : 'Delete account'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
