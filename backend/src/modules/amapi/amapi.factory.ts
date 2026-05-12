import { Provider } from '@nestjs/common';
import { AMAPI_SERVICE, IAmapiService } from './amapi.interface';
import { MockAmapiService } from './amapi-mock.service';
import { RealAmapiService } from './amapi-real.service';
import { EnvService } from '../../config/env.validation';

/**
 * AMAPI factory'is — pagal `AMAPI_MODE` env paskelbia mock arba real
 * implementaciją (ADR-002).
 */
export const AmapiProvider: Provider = {
  provide: AMAPI_SERVICE,
  inject: [EnvService, MockAmapiService, RealAmapiService],
  useFactory: (env: EnvService, mock: MockAmapiService, real: RealAmapiService): IAmapiService => {
    const mode = env.get<string>('AMAPI_MODE') ?? 'mock';
    if (mode === 'production') return real;
    return mock;
  },
};
