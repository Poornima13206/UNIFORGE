import { Injectable, Logger } from '@nestjs/common';

export interface LeetCodeSolvedCounts {
  easy: number;
  medium: number;
  hard: number;
}

export interface RecentAcceptedSubmission {
  titleSlug: string;
  title: string;
  timestamp: number; // unix seconds
}

export class ExternalSyncError extends Error {
  constructor(
    message: string,
    public readonly code: 'USER_NOT_FOUND' | 'UPSTREAM_UNAVAILABLE' | 'INVALID_RESPONSE',
  ) {
    super(message);
    this.name = 'ExternalSyncError';
  }
}

interface GraphQlProfileResponse {
  data?: {
    matchedUser?: {
      username: string;
      profile?: {
        aboutMe?: string | null;
      } | null;
    } | null;
  };
}

interface GraphQlStatsResponse {
  data?: {
    matchedUser?: {
      submitStatsGlobal?: {
        acSubmissionNum?: Array<{ difficulty: string; count: number }>;
      } | null;
    } | null;
  };
}

@Injectable()
export class LeetCodeAdapter {
  private readonly logger = new Logger(LeetCodeAdapter.name);
  private readonly endpoint = 'https://leetcode.com/graphql';

  async verifyBioCode(username: string, expectedCode: string): Promise<boolean> {
    const query = `
      query userPublicProfile($username: String!) {
        matchedUser(username: $username) {
          username
          profile {
            aboutMe
          }
        }
      }
    `;

    const payload = await this.executeGraphQl<GraphQlProfileResponse>(query, { username });
    const matchedUser = payload.data?.matchedUser;
    if (!matchedUser) {
      throw new ExternalSyncError(`LeetCode user "${username}" does not exist`, 'USER_NOT_FOUND');
    }

    const bio = matchedUser.profile?.aboutMe ?? '';
    return bio.includes(expectedCode);
  }

  async fetchSolvedCounts(username: string): Promise<LeetCodeSolvedCounts> {
    const query = `
      query userProblemsSolved($username: String!) {
        matchedUser(username: $username) {
          submitStatsGlobal {
            acSubmissionNum {
              difficulty
              count
            }
          }
        }
      }
    `;

    const payload = await this.executeGraphQl<GraphQlStatsResponse>(query, { username });
    const matchedUser = payload.data?.matchedUser;
    if (!matchedUser) {
      throw new ExternalSyncError(`LeetCode user "${username}" does not exist`, 'USER_NOT_FOUND');
    }

    const counts = matchedUser.submitStatsGlobal?.acSubmissionNum;
    if (!Array.isArray(counts)) {
      throw new ExternalSyncError('Missing LeetCode submission stats', 'INVALID_RESPONSE');
    }

    const map = new Map<string, number>();
    for (const item of counts) {
      map.set(item.difficulty.toLowerCase(), Number(item.count) || 0);
    }

    return {
      easy: map.get('easy') ?? 0,
      medium: map.get('medium') ?? 0,
      hard: map.get('hard') ?? 0,
    };
  }

  async fetchRecentAcceptedSubmissions(
    username: string,
    limit = 20,
  ): Promise<RecentAcceptedSubmission[]> {
    const query = `
      query recentAcSubmissions($username: String!, $limit: Int!) {
        recentAcSubmissionList(username: $username, limit: $limit) {
          title
          titleSlug
          timestamp
        }
      }
    `;

    try {
      const payload = await this.executeGraphQl<{
        data?: {
          recentAcSubmissionList?: Array<{
            title: string;
            titleSlug: string;
            timestamp: string | number;
          }> | null;
        };
      }>(query, { username, limit });

      const list = payload.data?.recentAcSubmissionList ?? [];
      return list.map((item) => ({
        title: item.title,
        titleSlug: item.titleSlug.toLowerCase(),
        timestamp: Number(item.timestamp),
      }));
    } catch (error) {
      this.logger.warn(
        `Could not fetch recent submissions for ${username}: ${
          error instanceof Error ? error.message : 'unknown'
        }`,
      );
      return [];
    }
  }

  private async executeGraphQl<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    let response: Response;
    try {
      response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Referer: 'https://leetcode.com',
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(8000),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Network error';
      this.logger.warn(`LeetCode request failed: ${msg}`);
      throw new ExternalSyncError(`LeetCode unavailable: ${msg}`, 'UPSTREAM_UNAVAILABLE');
    }

    if (!response.ok) {
      throw new ExternalSyncError(
        `LeetCode responded with HTTP ${response.status}`,
        'UPSTREAM_UNAVAILABLE',
      );
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new ExternalSyncError('Invalid JSON response from LeetCode', 'INVALID_RESPONSE');
    }
  }
}
