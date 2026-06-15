import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class QueryReportDto {
  @Type(() => Number)
  @IsInt({ message: 'O mês deve ser um número inteiro' })
  @Min(1, { message: 'O mês deve estar entre 1 e 12' })
  @Max(12, { message: 'O mês deve estar entre 1 e 12' })
  month: number;

  @Type(() => Number)
  @IsInt({ message: 'O ano deve ser um número inteiro' })
  @Min(2000, { message: 'Ano inválido' })
  @Max(2100, { message: 'Ano inválido' })
  year: number;
}
