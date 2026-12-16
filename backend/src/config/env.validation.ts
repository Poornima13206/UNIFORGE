import * as Joi from 'joi';

export interface EnvConfig {
  NODE_ENV: 'development' | 'test' | 'production';
  APP_PORT: number;
  FRONTEND_URL: string;
  DATABASE_URL: string;
  REDIS_HOST: string;
  REDIS_PORT: number;
  COOKIE_NAME: string;
  COOKIE_SECRET: string;
  COOKIE_SECURE: boolean;
  COOKIE_SAME_SITE: 'lax' | 'strict' | 'none';
  COOKIE_HTTP_ONLY: boolean;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GITHUB_CALLBACK_URL?: string;
  LLM_API_URL?: string;
  LLM_API_KEY?: string;
  LLM_MODEL?: string;
  EMBEDDINGS_API_URL?: string;
  EMBEDDINGS_API_KEY?: string;
  EMBEDDINGS_MODEL?: string;
}

export const envValidationSchema = Joi.object<EnvConfig>({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').required(),
  APP_PORT: Joi.number().port().required(),
  FRONTEND_URL: Joi.string().uri().required(),
  DATABASE_URL: Joi.string()
    .pattern(/^postgres(ql)?:\/\//)
    .required()
    .messages({
      'string.pattern.base': 'DATABASE_URL must be a valid postgresql:// connection URI',
    }),
  REDIS_HOST: Joi.string().min(1).required(),
  REDIS_PORT: Joi.number().port().required(),
  COOKIE_NAME: Joi.string().min(1).required(),
  COOKIE_SECRET: Joi.string().min(16).required(),
  COOKIE_SECURE: Joi.boolean().required(),
  COOKIE_SAME_SITE: Joi.string().valid('lax', 'strict', 'none').required(),
  COOKIE_HTTP_ONLY: Joi.boolean().required(),
  JWT_SECRET: Joi.string().min(16).required(),
  JWT_EXPIRES_IN: Joi.string().default('7d'),
  GITHUB_CLIENT_ID: Joi.string().allow('').optional(),
  GITHUB_CLIENT_SECRET: Joi.string().allow('').optional(),
  GITHUB_CALLBACK_URL: Joi.string().uri().allow('').optional(),
  LLM_API_URL: Joi.string().uri().allow('').optional(),
  LLM_API_KEY: Joi.string().allow('').optional(),
  LLM_MODEL: Joi.string().allow('').optional(),
  EMBEDDINGS_API_URL: Joi.string().uri().allow('').optional(),
  EMBEDDINGS_API_KEY: Joi.string().allow('').optional(),
  EMBEDDINGS_MODEL: Joi.string().allow('').optional(),
});

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const { error, value } = envValidationSchema.validate(config, {
    abortEarly: false,
    allowUnknown: true,
    convert: true,
  });

  if (error) {
    const missingOrInvalid = error.details.map((detail) => detail.message).join('; ');
    throw new Error(`Configuration validation failed: ${missingOrInvalid}`);
  }

  return value;
}
