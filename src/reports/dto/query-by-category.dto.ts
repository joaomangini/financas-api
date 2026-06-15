import { TransactionType } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';
import { QueryReportDto } from './query-report.dto';

export class QueryByCategoryDto extends QueryReportDto {
  @IsOptional()
  @IsEnum(TransactionType, {
    message: 'Tipo inválido (use INCOME ou EXPENSE)',
  })
  type?: TransactionType;
}
