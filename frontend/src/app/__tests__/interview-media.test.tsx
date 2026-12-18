import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StudentAiInterviewPage from '../student/interview/page';
import { apiFetch } from '@/lib/api';

vi.mock('@/components/ProtectedRoute', () => ({
  ProtectedRoute: ({ children }: { children: React.ReactNode }) => <>{children}</>,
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

const sessionsResponse = {
  usage: { used: 0, cap: 2 },
  llmConfigured: true,
  stats: {
    totalSessions: 0,
    completedSessions: 0,
    averageScore: null,
  },
  privacyNotice: 'Interview privacy notice',
  sessions: [],
};

describe('AI Interview browser media', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('continues to the text interview when camera permission is denied', async () => {
    vi.mocked(apiFetch).mockImplementation(async (path: string) => {
      if (path === '/interview/sessions/me') return sessionsResponse;
      if (path === '/interview/start') {
        return {
          canStart: true,
          sessionId: '11111111-1111-4111-8111-111111111111',
          turnNumber: 1,
          maxTurns: 8,
          question: 'Explain a completed DSA topic.',
          topicTag: 'DSA',
        };
      }
      throw new Error(`Unexpected API path: ${path}`);
    });

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(
          Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }),
        ),
      },
    });

    render(<StudentAiInterviewPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Start Technical Interview/i }));

    expect(await screen.findByText(/Camera permission denied/i)).toBeInTheDocument();
    expect(screen.getByText('Explain a completed DSA topic.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Submit & Next Question/i })).toBeDisabled();
  });

  it('supports browser recording controls, playback, and download', async () => {
    const stopTrack = vi.fn();
    const stream = {
      getTracks: () => [{ stop: stopTrack }],
    } as unknown as MediaStream;

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue(stream),
      },
    });

    class MockMediaRecorder {
      static isTypeSupported = vi.fn().mockReturnValue(true);
      state = 'inactive';
      mimeType = 'video/webm';
      ondataavailable: ((event: BlobEvent) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;

      constructor() {}

      start() {
        this.state = 'recording';
      }

      stop() {
        this.state = 'inactive';
        if (this.ondataavailable) {
          this.ondataavailable({ data: new Blob(['recording'], { type: 'video/webm' }) } as BlobEvent);
        }
        this.onstop?.();
      }
    }

    Object.defineProperty(window, 'MediaRecorder', {
      configurable: true,
      value: MockMediaRecorder,
    });
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn().mockReturnValue('blob:test-recording'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    vi.mocked(apiFetch).mockImplementation(async (path: string) => {
      if (path === '/interview/sessions/me') return sessionsResponse;
      if (path === '/interview/start') {
        return {
          canStart: true,
          sessionId: '11111111-1111-4111-8111-111111111111',
          turnNumber: 1,
          maxTurns: 8,
          question: 'Explain a completed DSA topic.',
          topicTag: 'DSA',
        };
      }
      if (path.endsWith('/answer')) {
        return {
          completed: true,
          evaluation: { score: 85, feedback: 'Clear explanation.' },
          report: {
            overallScore: 85,
            weakTopics: [],
            suggestions: 'Strong performance across your completed topics.',
          },
        };
      }
      throw new Error(`Unexpected API path: ${path}`);
    });

    render(<StudentAiInterviewPage />);
    fireEvent.click(await screen.findByRole('button', { name: /Start Technical Interview/i }));

    const startRecording = await screen.findByRole('button', { name: /Start Recording/i });
    await waitFor(() => expect(startRecording).toBeEnabled());
    fireEvent.click(startRecording);
    expect(screen.getByText(/Recording locally in this browser/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Stop Recording/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Stop Camera/i })).toBeEnabled();
    });

    fireEvent.change(screen.getByPlaceholderText(/Write your technical answer/i), {
      target: { value: 'I used a hash map and explained the time complexity clearly.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Submit & Finish Interview/i }));

    expect(await screen.findByText(/Interview Report/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Recorded interview playback/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Download Recording/i })).toHaveAttribute(
      'download',
      'uniforge-interview.webm',
    );
    await waitFor(() => expect(stopTrack).toHaveBeenCalled());
  });
});
