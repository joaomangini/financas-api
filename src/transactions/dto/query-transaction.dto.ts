import { TransactionType } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsUUID } from 'class-validator';

export class QueryTransactionDto {
  @IsOptional()
  @IsEnum(TransactionType, {
    message: 'Tipo inválido (use INCOME ou EXPENSE)',
  })
  type?: TransactionType;

  @IsOptional()
  @IsUUID(undefined, { message: 'Conta inválida' })
  accountId?: string;

  @IsOptional()
  @IsUUID(undefined, { message: 'Categoria inválida' })
  categoryId?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Data inicial inválida (use ISO 8601)' })
  from?: string;

  @IsOptional()
  @IsDateString({}, { message: 'Data final inválida (use ISO 8601)' })
  to?: string;
}
