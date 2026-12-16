import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvConfig } from './env.validation';

@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  get nodeEnv(): EnvConfig['NODE_ENV'] {
    return this.configService.get('NODE_ENV', { infer: true });
  }

  get appPort(): number {
    return this.configService.get('APP_PORT', { infer: true });
  }

  get frontendUrl(): string {
    return this.configService.get('FRONTEND_URL', { infer: true });
  }

  get databaseUrl(): string {
    return this.configService.get('DATABASE_URL', { infer: true });
  }

  get redisHost(): string {
    return this.configService.get('REDIS_HOST', { infer: true });
  }

  get redisPort(): number {
    return this.configService.get('REDIS_PORT', { infer: true });
  }

  get cookieName(): string {
    return this.configService.get('COOKIE_NAME', { infer: true });
  }

  get cookieSecret(): string {
    return this.configService.get('COOKIE_SECRET', { infer: true });
  }

  get cookieSecure(): boolean {
    return this.configService.get('COOKIE_SECURE', { infer: true });
  }

  get cookieSameSite(): EnvConfig['COOKIE_SAME_SITE'] {
    return this.configService.get('COOKIE_SAME_SITE', { infer: true });
  }

  get cookieHttpOnly(): boolean {
    return this.configService.get('COOKIE_HTTP_ONLY', { infer: true });
  }

  get jwtSecret(): string {
    return this.configService.get('JWT_SECRET', { infer: true });
  }

  get jwtExpiresIn(): string {
    return this.configService.get('JWT_EXPIRES_IN', { infer: true });
  }

  get githubClientId(): string {
    return this.configService.get('GITHUB_CLIENT_ID', { infer: true }) || '';
  }

  get githubClientSecret(): string {
    return this.configService.get('GITHUB_CLIENT_SECRET', { infer: true }) || '';
  }

  get githubCallbackUrl(): string {
    return (
      this.configService.get('GITHUB_CALLBACK_URL', { infer: true }) ||
      `http://localhost:${this.appPort}/api/v1/student/accounts/github/callback`
    );
  }

  get llmApiUrl(): string {
    return this.configService.get('LLM_API_URL', { infer: true }) || 'https://api.openai.com/v1';
  }

  get llmApiKey(): string {
    return this.configService.get('LLM_API_KEY', { infer: true }) || '';
  }

  get llmModel(): string {
    return this.configService.get('LLM_MODEL', { infer: true }) || 'gpt-4o-mini';
  }

  get embeddingsApiUrl(): string {
    return this.configService.get('EMBEDDINGS_API_URL', { infer: true }) || this.llmApiUrl;
  }

  get embeddingsApiKey(): string {
    return this.configService.get('EMBEDDINGS_API_KEY', { infer: true }) || this.llmApiKey;
  }

  get embeddingsModel(): string {
    return this.configService.get('EMBEDDINGS_MODEL', { infer: true }) || 'text-embedding-3-small';
  }
}
