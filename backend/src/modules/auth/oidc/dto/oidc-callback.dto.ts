import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Entra ID callback'o query string'as. Spec'as (OIDC core §3.1.2.5):
 *   ?code=...&state=...
 * Klaidos atveju:
 *   ?error=...&error_description=...&state=...
 */
export class OidcCallbackDto {
  @ApiPropertyOptional({ description: 'Authorization code iš Entra ID' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  code?: string;

  @ApiProperty({ description: 'CSRF state parametras (privalomas)' })
  @IsString()
  @MaxLength(128)
  state!: string;

  @ApiPropertyOptional({ description: 'Klaidos kodas, jei autentifikacija nepavyko' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  error?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  error_description?: string;
}
