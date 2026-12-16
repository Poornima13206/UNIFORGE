import {
  ArgumentsHost,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AllExceptionsFilter } from './http-exception.filter';

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  function createMockHost() {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ method: 'GET', url: '/api/v1/test' }),
      }),
    } as unknown as ArgumentsHost;

    return { host, status, json };
  }

  it.each([
    [new UnauthorizedException('Not logged in'), 401, 'Unauthorized'],
    [new ForbiddenException('Role not allowed'), 403, 'Forbidden'],
    [new NotFoundException('Not found'), 404, 'Not Found'],
    [new UnprocessableEntityException('Bad input'), 422, 'Unprocessable Entity'],
  ])('formats standard error %p cleanly', (exception, expectedStatus, expectedError) => {
    const { host, status, json } = createMockHost();
    filter.catch(exception, host);

    expect(status).toHaveBeenCalledWith(expectedStatus);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: expectedStatus,
        error: expectedError,
        path: '/api/v1/test',
      }),
    );
  });
});
