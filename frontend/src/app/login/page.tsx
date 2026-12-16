'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth, type AuthUserProfile } from '@/components/AuthProvider';
import { ApiError, apiFetch } from '@/lib/api';

interface LoginFormValues {
  email: string;
  password: string;
  captchaAnswer: string;
}

interface CaptchaChallengeResponse {
  captchaToken: string;
  imageDataUrl: string;
}

export default function LoginPage() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [captcha, setCaptcha] = useState<CaptchaChallengeResponse | null>(null);
  const [captchaLoading, setCaptchaLoading] = useState(true);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>();

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    try {
      const challenge = await apiFetch<CaptchaChallengeResponse>('/auth/captcha');
      setCaptcha(challenge);
      setValue('captchaAnswer', '');
    } catch {
      setCaptcha(null);
    } finally {
      setCaptchaLoading(false);
    }
  }, [setValue]);

  useEffect(() => {
    void loadCaptcha();
  }, [loadCaptcha]);

  useEffect(() => {
    if (user) {
      const target =
        user.role === 'admin' ? '/admin' : user.role === 'faculty' ? '/faculty' : '/student';
      router.replace(target);
    }
  }, [user, router]);

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    if (!captcha?.captchaToken) {
      setServerError('CAPTCHA challenge unavailable. Please click Refresh.');
      return;
    }
    try {
      const res = await apiFetch<{ user: AuthUserProfile }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: values.email,
          password: values.password,
          captchaToken: captcha.captchaToken,
          captchaAnswer: values.captchaAnswer,
        }),
      });
      await refreshUser();
      const role = res.user.role;
      router.push(role === 'admin' ? '/admin' : role === 'faculty' ? '/faculty' : '/student');
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to reach the server. Please try again.');
      }
      await loadCaptcha();
    }
  };

  return (
    <div className="mx-auto max-w-md">
      <section className="rounded-xl border border-border bg-card p-6">
        <h1 className="text-2xl font-semibold text-ink">Sign In</h1>
        <p className="mt-1 text-sm text-muted">
          Use your college-provisioned email and password. Self-registration is disabled.
        </p>

        {serverError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-status-rejected bg-canvas px-4 py-3 text-sm text-status-rejected"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-ink">
              College Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="name@college.edu"
              className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
              {...register('email', {
                required: 'Email is required',
                pattern: {
                  value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                  message: 'Enter a valid email address',
                },
              })}
            />
            {errors.email && (
              <p className="mt-1 text-xs text-status-rejected">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-ink">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              className="mt-1 w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
              {...register('password', {
                required: 'Password is required',
              })}
            />
            {errors.password && (
              <p className="mt-1 text-xs text-status-rejected">{errors.password.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="captchaAnswer" className="block text-sm font-medium text-ink">
              Verification Code
            </label>
            <div className="mt-1 flex items-center gap-3">
              {captcha?.imageDataUrl ? (
                <img
                  src={captcha.imageDataUrl}
                  alt="CAPTCHA verification challenge"
                  className="h-12 w-44 rounded-lg border border-border bg-canvas object-contain"
                />
              ) : (
                <div className="flex h-12 w-44 items-center justify-center rounded-lg border border-border bg-canvas text-xs text-muted">
                  {captchaLoading ? 'Loading CAPTCHA...' : 'CAPTCHA unavailable'}
                </div>
              )}
              <button
                type="button"
                onClick={() => void loadCaptcha()}
                className="rounded-lg border border-border bg-canvas px-3 py-2 text-xs font-medium text-ink hover:border-primary"
              >
                Refresh
              </button>
            </div>
            <input
              id="captchaAnswer"
              type="text"
              autoComplete="off"
              placeholder="Enter characters shown above"
              className="mt-2 w-full rounded-lg border border-border bg-canvas px-3 py-2 font-mono text-sm uppercase text-ink focus:border-primary focus:outline-none"
              {...register('captchaAnswer', {
                required: 'CAPTCHA code is required',
              })}
            />
            {errors.captchaAnswer && (
              <p className="mt-1 text-xs text-status-rejected">{errors.captchaAnswer.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-card hover:bg-primary-hover disabled:opacity-60"
          >
            {isSubmitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </section>
    </div>
  );
}
