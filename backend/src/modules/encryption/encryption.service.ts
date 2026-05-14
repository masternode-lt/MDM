import { Injectable, OnModuleInit } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'crypto';
import { EnvService } from '../../config/env.validation';

const ALG = 'aes-256-gcm';
const IV_BYTES = 12; // GCM recommended
const TAG_BYTES = 16;

/**
 * AES-256-GCM šifravimas jautriems laukams (ADR-003).
 *
 * Saugomas formatas: `v1:<iv_b64>:<tag_b64>:<ciphertext_b64>`
 * Versijos prefiksas leis ateityje rotuoti raktą / algoritmą be DB schemos
 * pakeitimo (žr. docs/raktu-rotacija.md).
 */
@Injectable()
export class EncryptionService implements OnModuleInit {
  private key!: Buffer;

  constructor(private readonly env: EnvService) {}

  onModuleInit(): void {
    const raw = this.env.getOrThrow<string>('ENCRYPTION_KEY');
    const decoded = Buffer.from(raw, 'base64');
    if (decoded.length !== 32) {
      throw new Error(
        `ENCRYPTION_KEY turi būti 32 baitai base64-koduoti (gauta ${decoded.length}).`,
      );
    }
    this.key = decoded;
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALG, this.key, iv, { authTagLength: TAG_BYTES });
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `v1:${iv.toString('base64')}:${authTag.toString('base64')}:${ciphertext.toString('base64')}`;
  }

  decrypt(payload: string): string {
    const parts = payload.split(':');
    if (parts.length !== 4 || parts[0] !== 'v1') {
      throw new Error('Nepalaikomas šifrato formatas');
    }
    const [, ivB64, tagB64, ctB64] = parts;
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(tagB64, 'base64');
    const ciphertext = Buffer.from(ctB64, 'base64');
    if (iv.length !== IV_BYTES || authTag.length !== TAG_BYTES) {
      throw new Error('Negaliojantis IV arba auth tag');
    }
    const decipher = createDecipheriv(ALG, this.key, iv, { authTagLength: TAG_BYTES });
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plaintext.toString('utf8');
  }

  /**
   * SHA-256 hash'as ne-šifravimo tikslams (deterministinis lookup'as,
   * pvz. refresh token paieška DB pagal hash'ą).
   */
  hash(value: string): string {
    return createHash('sha256').update(value, 'utf8').digest('hex');
  }
}
