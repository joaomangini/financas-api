import { TransactionType } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
} from 'class-validator';

export class CreateTransactionDto {
  @IsString()
  @IsNotEmpty({ message: 'A descrição é obrigatória' })
  description: string;

  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'O valor deve ser um número com até 2 casas decimais' },
  )
  @IsPositive({ message: 'O valor deve ser positivo' })
  amount: number;

  @IsEnum(TransactionType, {
    message: 'Tipo inválido (use INCOME ou EXPENSE)',
  })
  type: TransactionType;

  @IsOptional()
  @IsDateString({}, { message: 'Data inválida (use ISO 8601)' })
  date?: string;

  @IsUUID(undefined, { message: 'Conta inválida' })
  accountId: string;

  @IsOptional()
  @IsUUID(undefined, { message: 'Categoria inválida' })
  categoryId?: string;
}
