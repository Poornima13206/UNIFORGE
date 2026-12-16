import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/components/AuthProvider';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { apiFetch } from '@/lib/api';
import LoginPage from '../login/page';

const mockPush = vi.fn();
const mockReplace = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => '/login',
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

vi.mock('@/lib/api', async () => {
  class MockApiError extends Error {
    constructor(
      public statusCode: number,
      message: string,
    ) {
      super(message);
    }
  }
  return {
    ApiError: MockApiError,
    apiFetch: vi.fn(),
  };
});

describe('Phase 1 Auth & ProtectedRoute', () => {
  it('validates login form including CAPTCHA and has no signup link', async () => {
    vi.mocked(apiFetch).mockImplementation(async (path: string) => {
      if (path === '/auth/captcha') {
        return {
          captchaToken: 'mock.token',
          imageDataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        };
      }
      throw new Error('Not logged in');
    });

    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>,
    );

    expect(screen.queryByText(/sign up/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Self-registration is disabled/i)).toBeInTheDocument();
    expect(await screen.findByAltText(/CAPTCHA verification challenge/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));
    expect(await screen.findByText(/Email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/Password is required/i)).toBeInTheDocument();
    expect(screen.getByText(/CAPTCHA code is required/i)).toBeInTheDocument();
  });

  it('redirects unauthenticated users and blocks mismatched roles with 403 UI', async () => {
    vi.mocked(apiFetch).mockRejectedValueOnce(new Error('Not logged in'));
    const { unmount } = render(
      <AuthProvider>
        <ProtectedRoute allowedRoles={['student']}>
          <div>Secret</div>
        </ProtectedRoute>
      </AuthProvider>,
    );

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/login'));
    unmount();

    vi.mocked(apiFetch).mockResolvedValueOnce({
      user: {
        id: 's1',
        email: 'aarav.sharma@college.edu',
        role: 'student',
        status: 'active',
        hodFlag: false,
        fullName: 'Aarav Sharma',
      },
    });

    render(
      <AuthProvider>
        <ProtectedRoute allowedRoles={['admin']}>
          <div>Admin Secret</div>
        </ProtectedRoute>
      </AuthProvider>,
    );

    expect(await screen.findByText(/403 — Role Not Allowed/i)).toBeInTheDocument();
    expect(screen.queryByText('Admin Secret')).not.toBeInTheDocument();
  });
});
