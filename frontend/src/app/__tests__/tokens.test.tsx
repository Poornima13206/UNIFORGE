import { render, screen } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/components/AuthProvider';
import HomePage from '../page';
import FacultyPortalPage from '../faculty/page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/lib/api', () => ({
  ApiError: class ApiError extends Error {
    constructor(
      public statusCode: number,
      message: string,
    ) {
      super(message);
    }
  },
  apiFetch: vi.fn((pathUrl: string) => {
    if (pathUrl === '/auth/me') {
      return Promise.resolve({
        user: {
          id: 'f1',
          email: 'kavitha.murthy@college.edu',
          role: 'faculty',
          status: 'active',
          hodFlag: true,
        },
      });
    }
    if (pathUrl === '/faculty/dashboard') {
      return Promise.resolve({
        faculty: {
          userId: 'f1',
          fullName: 'Dr. Kavitha Murthy',
          designation: 'Professor & HOD',
          hodFlag: true,
          departmentCode: 'CSE',
          departmentName: 'Computer Science and Engineering',
        },
        pendingReviewCount: 0,
        proctees: [],
        alerts: [],
      });
    }
    return Promise.resolve([]);
  }),
}));

describe('Phase 0-2 Frontend Shell, Faculty Portal & Design Tokens', () => {
  it('renders design token swatches and font specimen on the overview page', () => {
    render(<HomePage />);

    expect(
      screen.getByRole('heading', { name: /College Competition Platform/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('--color-primary')).toBeInTheDocument();
    expect(screen.getByText('--color-streak')).toBeInTheDocument();
    expect(screen.getByText('--color-medium')).toBeInTheDocument();
  });

  it('renders the real Faculty Portal with empty-state proctees message when 0 proctees', async () => {
    render(
      <AuthProvider>
        <FacultyPortalPage />
      </AuthProvider>,
    );
    expect(await screen.findByText(/Dr\. Kavitha Murthy/i)).toBeInTheDocument();
    expect(screen.getByText(/Pending Certificate Review Queue/i)).toBeInTheDocument();
    expect(screen.getByText(/No proctees assigned to you yet/i)).toBeInTheDocument();
  });

  it('uses zero hard-coded hex colours in any .tsx component', () => {
    const srcDir = path.resolve(__dirname, '../..');
    const tsxFiles: string[] = [];

    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(fullPath);
        } else if (entry.name.endsWith('.tsx')) {
          tsxFiles.push(fullPath);
        }
      }
    };

    walk(srcDir);
    expect(tsxFiles.length).toBeGreaterThan(0);

    for (const file of tsxFiles) {
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });
});
