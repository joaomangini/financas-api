import { TransactionType } from '@prisma/client';
import {
  IsEnum,
  IsHexColor,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export class CreateCategoryDto {
  @IsString()
  @IsNotEmpty({ message: 'O nome da categoria é obrigatório' })
  name: string;

  @IsEnum(TransactionType, {
    message: 'Tipo inválido (use INCOME ou EXPENSE)',
  })
  type: TransactionType;

  @IsOptional()
  @IsHexColor({ message: 'A cor deve estar no formato hexadecimal (#RRGGBB)' })
  color?: string;
}
