import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  const validEnv = {
    NODE_ENV: 'development',
    APP_PORT: '4000',
    FRONTEND_URL: 'http://localhost:3000',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    REDIS_HOST: 'localhost',
    REDIS_PORT: '6379',
    COOKIE_NAME: 'ccp_session',
    COOKIE_SECRET: 'super_secret_cookie_key_1234',
    COOKIE_SECURE: 'false',
    COOKIE_SAME_SITE: 'lax',
    COOKIE_HTTP_ONLY: 'true',
    JWT_SECRET: 'super_secret_jwt_key_1234',
    JWT_EXPIRES_IN: '7d',
  };

  it('passes and converts valid environment variables', () => {
    const parsed = validateEnv(validEnv);
    expect(parsed.APP_PORT).toBe(4000);
    expect(parsed.REDIS_PORT).toBe(6379);
    expect(parsed.COOKIE_SECURE).toBe(false);
    expect(parsed.COOKIE_HTTP_ONLY).toBe(true);
  });

  it('throws a clear error when a required variable is missing', () => {
    const missingDb: Record<string, unknown> = { ...validEnv };
    delete missingDb.DATABASE_URL;
    expect(() => validateEnv(missingDb)).toThrow(/Configuration validation failed.*DATABASE_URL/);
  });

  it('throws when COOKIE_SECRET is too short', () => {
    expect(() => validateEnv({ ...validEnv, COOKIE_SECRET: 'short' })).toThrow(
      /Configuration validation failed.*COOKIE_SECRET/,
    );
  });
});
