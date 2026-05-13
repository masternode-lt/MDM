import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class OidcStartDto {
  /**
   * Po sėkmingo prisijungimo — kur grąžinti vartotoją UI lygmenyje
   * (pvz. `/devices/abc`). Saugoma `state'e`, validuojama callback'e.
   */
  @ApiPropertyOptional({ description: 'Grįžimo URL UI viduje po SSO', example: '/dashboard' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  returnTo?: string;
}
