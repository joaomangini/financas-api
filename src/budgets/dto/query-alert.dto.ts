import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { QueryBudgetDto } from './query-budget.dto';

export class QueryAlertDto extends QueryBudgetDto {
  /**
   * Dispara o alerta quando o gasto atinge este % do planejado.
   * Padrão 100 (apenas orçamentos estourados). Ex.: 80 avisa antes de estourar.
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'O limite (threshold) deve ser um número inteiro' })
  @Min(1, { message: 'O limite deve estar entre 1 e 100' })
  @Max(100, { message: 'O limite deve estar entre 1 e 100' })
  threshold?: number;
}
