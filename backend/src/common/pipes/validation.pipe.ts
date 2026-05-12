import { BadRequestException, ValidationPipe } from '@nestjs/common';

/**
 * Bendra ValidationPipe konfigūracija — naudojama globaliai (main.ts) ir
 * gali būti perpanaudota controller/method lygmenyje.
 *
 * KSRA reikalavimas: `whitelist` + `forbidNonWhitelisted` — užtikrina,
 * kad neleistinos savybės iš payload'o atmetamos.
 */
export const buildValidationPipe = (): ValidationPipe =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    transform: true,
    transformOptions: {
      enableImplicitConversion: false,
    },
    exceptionFactory: (errors) => {
      const messages = errors.flatMap((err) =>
        Object.values(err.constraints ?? {}),
      );
      return new BadRequestException({
        statusCode: 400,
        error: 'Bad Request',
        message: messages,
      });
    },
  });
