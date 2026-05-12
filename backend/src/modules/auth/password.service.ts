import { BadRequestException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

const BCRYPT_COST = 12;

/**
 * Slaptažodžių politika (PROMPT.md 2.2, KSRA): min 14 simb.,
 * kompleksiškumas (didžiosios + mažosios + skaitmenys + spec.),
 * istorijos paskutiniai 5, rotacija 90 d.
 *
 * Bcrypt cost 12 — pakankamai stiprus 2026 metams. Hash'ai patys savaime
 * yra tikslingai brangūs prie offline brute-force.
 */
@Injectable()
export class PasswordService {
  async hash(plaintext: string): Promise<string> {
    return bcrypt.hash(plaintext, BCRYPT_COST);
  }

  async verify(plaintext: string, hash: string): Promise<boolean> {
    try {
      return await bcrypt.compare(plaintext, hash);
    } catch {
      return false;
    }
  }

  /**
   * Validuoja politikos atitikimą.
   * Meta BadRequestException su detaliais kriterijų pažeidimais.
   */
  validatePolicy(password: string, opts?: { email?: string }): void {
    const errors: string[] = [];
    if (password.length < 14) errors.push('Slaptažodis turi būti bent 14 simbolių');
    if (!/[a-z]/.test(password)) errors.push('Privaloma bent viena mažoji raidė');
    if (!/[A-Z]/.test(password)) errors.push('Privaloma bent viena didžioji raidė');
    if (!/[0-9]/.test(password)) errors.push('Privalomas bent vienas skaitmuo');
    if (!/[!@#$%^&*(),.?":{}|<>_\-+=\[\]\\;\/`~]/.test(password)) {
      errors.push('Privalomas bent vienas specialus simbolis');
    }
    if (opts?.email && password.toLowerCase().includes(opts.email.split('@')[0].toLowerCase())) {
      errors.push('Slaptažodis negali turėti email\'o dalies');
    }
    if (errors.length > 0) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: errors,
      });
    }
  }

  async isInHistory(plaintext: string, history: string[]): Promise<boolean> {
    for (const oldHash of history) {
      if (await bcrypt.compare(plaintext, oldHash)) return true;
    }
    return false;
  }

  /**
   * Generuoja stiprų atsitiktinį slaptažodį (bootstrap'ui).
   */
  generateRandom(length = 24): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*';
    const buf = require('crypto').randomBytes(length);
    let out = '';
    for (let i = 0; i < length; i++) out += alphabet[buf[i] % alphabet.length];
    return out;
  }
}
