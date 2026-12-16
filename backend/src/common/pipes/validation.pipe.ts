import { UnprocessableEntityException, ValidationError, ValidationPipe } from '@nestjs/common';

export function createGlobalValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors: ValidationError[]) => {
      const details = errors.map((err) => ({
        field: err.property,
        constraints: err.constraints ? Object.values(err.constraints) : ['Invalid value'],
      }));

      return new UnprocessableEntityException({
        statusCode: 422,
        error: 'Unprocessable Entity',
        message: 'Validation failed',
        details,
      });
    },
  });
}
