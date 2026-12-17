'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Flame, KeyRound, Lock, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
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
    <div className="mx-auto max-w-md py-6">
      <section className="uniforge-card overflow-hidden rounded-2xl">
        <div className="bg-gradient-to-r from-navy via-primary to-primary-soft px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">Sign In to Uniforge</h1>
              <p className="text-xs text-white/80">
                Use your college-provisioned email and password.
              </p>
            </div>
          </div>
        </div>

        <div className="p-6">
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-border bg-subtle px-3 py-2 text-xs text-muted">
            <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
            <span>Closed college allowlist · Self-registration is disabled.</span>
          </div>

          {serverError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-status-rejected/40 bg-subtle px-4 py-3 text-sm text-status-rejected"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="block text-xs font-semibold text-ink">
                College Email
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@college.edu"
                  className="w-full rounded-xl border border-border bg-subtle py-2 pl-9 pr-3 text-sm text-ink focus:border-primary focus:outline-none"
                  {...register('email', {
                    required: 'Email is required',
                    pattern: {
                      value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                      message: 'Enter a valid email address',
                    },
                  })}
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-status-rejected">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-ink">
                Password
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-border bg-subtle py-2 pl-9 pr-3 text-sm text-ink focus:border-primary focus:outline-none"
                  {...register('password', {
                    required: 'Password is required',
                  })}
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-status-rejected">{errors.password.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="captchaAnswer" className="block text-xs font-semibold text-ink">
                Verification Code
              </label>
              <div className="mt-1.5 flex items-center gap-3">
                {captcha?.imageDataUrl ? (
                  <img
                    src={captcha.imageDataUrl}
                    alt="CAPTCHA verification challenge"
                    className="h-12 w-44 rounded-xl border border-border bg-subtle object-contain"
                  />
                ) : (
                  <div className="flex h-12 w-44 items-center justify-center rounded-xl border border-border bg-subtle text-xs text-muted">
                    {captchaLoading ? 'Loading CAPTCHA...' : 'CAPTCHA unavailable'}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => void loadCaptcha()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-subtle px-3 py-2 text-xs font-medium text-ink hover:border-primary"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh
                </button>
              </div>
              <div className="relative mt-2">
                <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
                <input
                  id="captchaAnswer"
                  type="text"
                  autoComplete="off"
                  placeholder="Enter characters shown above"
                  className="w-full rounded-xl border border-border bg-subtle py-2 pl-9 pr-3 font-mono text-sm uppercase text-ink focus:border-primary focus:outline-none"
                  {...register('captchaAnswer', {
                    required: 'CAPTCHA code is required',
                  })}
                />
              </div>
              {errors.captchaAnswer && (
                <p className="mt-1 text-xs text-status-rejected">{errors.captchaAnswer.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-gradient-to-r from-primary to-primary-soft px-4 py-2.5 text-sm font-semibold text-white shadow-card transition hover:opacity-95 disabled:opacity-60"
            >
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
