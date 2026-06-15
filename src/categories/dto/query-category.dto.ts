import { TransactionType } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export class QueryCategoryDto {
  @IsOptional()
  @IsEnum(TransactionType, {
    message: 'Tipo inválido (use INCOME ou EXPENSE)',
  })
  type?: TransactionType;
}
