import { Injectable } from '@nestjs/common';
import { authenticator } from 'otplib';
import QRCode from 'qrcode';

/**
 * TOTP MFA (RFC 6238) — suderinama su Google Authenticator, Authy.
 * `otplib` defaultas: SHA-1, 6 skaitmenų, 30 sek. žingsnis.
 */
@Injectable()
export class MfaService {
  constructor() {
    authenticator.options = {
      digits: 6,
      step: 30,
      window: 1, // tolerancija +/-1 žingsnis (laikrodžio drift'as)
    };
  }

  async generate(
    accountName: string,
    issuer: string,
  ): Promise<{ secret: string; otpauthUrl: string; qrDataUrl: string }> {
    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(accountName, issuer, secret);
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 256,
    });
    return { secret, otpauthUrl, qrDataUrl };
  }

  verify(token: string, secret: string): boolean {
    try {
      return authenticator.check(token, secret);
    } catch {
      return false;
    }
  }
}
