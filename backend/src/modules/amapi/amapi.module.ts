import { Global, Module } from '@nestjs/common';
import { MockAmapiService } from './amapi-mock.service';
import { RealAmapiService } from './amapi-real.service';
import { AmapiProvider } from './amapi.factory';
import { AMAPI_SERVICE } from './amapi.interface';

@Global()
@Module({
  providers: [MockAmapiService, RealAmapiService, AmapiProvider],
  exports: [AMAPI_SERVICE],
})
export class AmapiModule {}
