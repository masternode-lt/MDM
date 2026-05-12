import { SetMetadata } from '@nestjs/common';

/**
 * Pažymi endpoint'ą kaip viešą (be JWT autentifikacijos).
 * Naudojama tik login, refresh, MFA setup pradiniam žingsniui ir healthcheck'ams.
 */
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
