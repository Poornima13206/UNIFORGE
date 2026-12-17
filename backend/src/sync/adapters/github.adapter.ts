import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';

@Injectable()
export class GitHubAdapter {
  constructor(private readonly config: AppConfigService) {}

  isConfigured(): boolean {
    return Boolean(this.config.githubClientId && this.config.githubClientSecret);
  }

  buildAuthorizeUrl(state: string): string {
    if (!this.isConfigured()) {
      throw new UnprocessableEntityException(
        'GitHub OAuth is not configured on this server (GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET missing)',
      );
    }

    const params = new URLSearchParams({
      client_id: this.config.githubClientId,
      redirect_uri: this.config.githubCallbackUrl,
      scope: 'read:user',
      state,
    });

    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  async exchangeCodeForUser(code: string): Promise<{ username: string; accountId: string }> {
    if (!this.isConfigured()) {
      throw new UnprocessableEntityException('GitHub OAuth is not configured on this server');
    }

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_id: this.config.githubClientId,
        client_secret: this.config.githubClientSecret,
        code,
        redirect_uri: this.config.githubCallbackUrl,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!tokenRes.ok) {
      throw new UnprocessableEntityException('Failed to exchange GitHub OAuth code');
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
    if (!tokenData.access_token) {
      throw new UnprocessableEntityException(tokenData.error || 'Missing GitHub access token');
    }

    const userRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'college-competition-platform',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!userRes.ok) {
      throw new UnprocessableEntityException('Failed to fetch GitHub user profile');
    }

    const userData = (await userRes.json()) as { id?: number | string; login?: string };
    if (!userData.login || userData.id === undefined || userData.id === null) {
      throw new UnprocessableEntityException('GitHub user profile or account ID unavailable');
    }

    return {
      username: userData.login,
      accountId: String(userData.id),
    };
  }

  async fetchPublicStats(username: string): Promise<{
    publicRepos: number;
    totalCommits: number;
    avatarUrl: string;
    profileBio: string;
    languages: Array<{ name: string; count: number }>;
    recentActivity: Array<{ date: string; count: number }>;
    repositories: Array<{
      name: string;
      url: string;
      description: string | null;
      language: string | null;
      stars: number;
      forks: number;
      updatedAt: string;
    }>;
  }> {
    let avatarUrl = '';
    let profileBio = '';
    try {
      const profileRes = await fetch(
        `https://api.github.com/users/${encodeURIComponent(username)}`,
        {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'college-competition-platform',
          },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (profileRes.ok) {
        const profile = (await profileRes.json()) as {
          avatar_url?: string;
          bio?: string | null;
        };
        avatarUrl = profile.avatar_url ?? '';
        profileBio = profile.bio ?? '';
      }
    } catch {
      // Non-fatal
    }

    const reposRes = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=30`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'college-competition-platform',
        },
        signal: AbortSignal.timeout(8000),
      },
    );

    if (!reposRes.ok) {
      throw new Error(`GitHub API responded with HTTP ${reposRes.status}`);
    }

    const repos = (await reposRes.json()) as Array<{
      name: string;
      html_url: string;
      description: string | null;
      language: string | null;
      stargazers_count: number;
      forks_count?: number;
      updated_at: string;
      fork: boolean;
    }>;

    const nonForks = repos.filter((r) => !r.fork);
    const langCounts = new Map<string, number>();
    for (const r of nonForks) {
      if (r.language) {
        langCounts.set(r.language, (langCounts.get(r.language) ?? 0) + 1);
      }
    }

    // Approximate recent commit activity via public events (official GitHub REST endpoint, no extra auth needed)
    let totalCommits = 0;
    const activityByDate = new Map<string, number>();
    try {
      const eventsRes = await fetch(
        `https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=100`,
        {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'college-competition-platform',
          },
          signal: AbortSignal.timeout(5000),
        },
      );
      if (eventsRes.ok) {
        const events = (await eventsRes.json()) as Array<{
          type: string;
          created_at?: string;
          payload?: { size?: number };
        }>;
        for (const ev of events) {
          if (ev.type === 'PushEvent') {
            const count = ev.payload?.size ?? 1;
            totalCommits += count;
            if (ev.created_at) {
              const istMs = new Date(ev.created_at).getTime() + 5.5 * 60 * 60 * 1000;
              const dateIst = new Date(istMs).toISOString().slice(0, 10);
              activityByDate.set(dateIst, (activityByDate.get(dateIst) ?? 0) + count);
            }
          }
        }
      }
    } catch {
      // Non-fatal if events endpoint times out
    }

    return {
      publicRepos: nonForks.length,
      totalCommits,
      avatarUrl,
      profileBio,
      languages: Array.from(langCounts.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count),
      recentActivity: Array.from(activityByDate.entries()).map(([date, count]) => ({
        date,
        count,
      })),
      repositories: nonForks.slice(0, 12).map((r) => ({
        name: r.name,
        url: r.html_url,
        description: r.description,
        language: r.language,
        stars: r.stargazers_count,
        forks: r.forks_count ?? 0,
        updatedAt: r.updated_at,
      })),
    };
  }
}
