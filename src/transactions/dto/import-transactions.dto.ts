import { IsNotEmpty, IsString, IsUUID } from 'class-validator';

export class ImportTransactionsDto {
  /** Conta de destino de todas as transações do CSV. */
  @IsUUID(undefined, { message: 'Conta inválida' })
  accountId: string;

  /**
   * Conteúdo do CSV em texto. Cabeçalho obrigatório com ao menos
   * `description,amount,type` (colunas opcionais: `date`, `category`).
   */
  @IsString()
  @IsNotEmpty({ message: 'O conteúdo do CSV é obrigatório' })
  csv: string;
}
