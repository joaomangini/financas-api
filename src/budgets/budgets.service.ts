import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Budget, Prisma, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { QueryAlertDto } from './dto/query-alert.dto';
import { QueryBudgetDto } from './dto/query-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';

const includeCategory = {
  category: { select: { id: true, name: true, color: true, type: true } },
} satisfies Prisma.BudgetInclude;

@Injectable()
export class BudgetsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateBudgetDto): Promise<Budget> {
    await this.assertExpenseCategory(userId, dto.categoryId);
    try {
      return await this.prisma.budget.create({
        data: {
          amount: dto.amount,
          month: dto.month,
          year: dto.year,
          userId,
          categoryId: dto.categoryId,
        },
        include: includeCategory,
      });
    } catch (error) {
      throw this.translateUniqueError(error);
    }
  }

  /**
   * Lista orçamentos com o comparativo "planejado vs gasto real".
   * Calcula o gasto uma vez por período (mês/ano) presente, evitando N+1.
   */
  async findAll(userId: string, query: QueryBudgetDto) {
    const where: Prisma.BudgetWhereInput = {
      userId,
      ...(query.month ? { month: query.month } : {}),
      ...(query.year ? { year: query.year } : {}),
    };

    const budgets = await this.prisma.budget.findMany({
      where,
      include: includeCategory,
      orderBy: [{ year: 'desc' }, { month: 'desc' }, { createdAt: 'asc' }],
    });
    if (budgets.length === 0) {
      return [];
    }

    // Períodos distintos (mês/ano) cobertos pelos orçamentos retornados.
    const periods = new Map<string, { month: number; year: number }>();
    for (const budget of budgets) {
      periods.set(`${budget.year}-${budget.month}`, {
        month: budget.month,
        year: budget.year,
      });
    }

    // Gasto real (despesas) por período + categoria.
    const spentByKey = new Map<string, Prisma.Decimal>();
    for (const { month, year } of periods.values()) {
      const grouped = await this.prisma.transaction.groupBy({
        by: ['categoryId'],
        where: {
          userId,
          type: TransactionType.EXPENSE,
          date: this.monthRange(month, year),
        },
        _sum: { amount: true },
      });
      for (const item of grouped) {
        if (!item.categoryId) continue;
        spentByKey.set(
          `${year}-${month}-${item.categoryId}`,
          item._sum.amount ?? new Prisma.Decimal(0),
        );
      }
    }

    return budgets.map((budget) => {
      const planned = new Prisma.Decimal(budget.amount);
      const spent =
        spentByKey.get(`${budget.year}-${budget.month}-${budget.categoryId}`) ??
        new Prisma.Decimal(0);
      return {
        id: budget.id,
        month: budget.month,
        year: budget.year,
        category: budget.category,
        planned: planned.toNumber(),
        spent: spent.toNumber(),
        remaining: planned.minus(spent).toNumber(),
        percentage: planned.isZero()
          ? 0
          : spent.div(planned).times(100).toDecimalPlaces(2).toNumber(),
        exceeded: spent.greaterThan(planned),
      };
    });
  }

  /**
   * Orçamentos que dispararam alerta no período: o gasto real já atingiu
   * (ou ultrapassou) `threshold`% do planejado. Padrão 100% = apenas estourados.
   * Reaproveita o cálculo de findAll para não duplicar lógica.
   */
  async alerts(userId: string, query: QueryAlertDto) {
    const threshold = query.threshold ?? 100;
    const budgets = await this.findAll(userId, {
      month: query.month,
      year: query.year,
    });
    return budgets
      .filter((budget) => budget.percentage >= threshold)
      .map((budget) => ({
        ...budget,
        over: Math.max(0, Math.round((budget.spent - budget.planned) * 100) / 100),
      }));
  }

  async findOne(userId: string, id: string): Promise<Budget> {
    const budget = await this.prisma.budget.findFirst({
      where: { id, userId },
      include: includeCategory,
    });
    if (!budget) {
      throw new NotFoundException('Orçamento não encontrado');
    }
    return budget;
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateBudgetDto,
  ): Promise<Budget> {
    await this.findOne(userId, id);
    if (dto.categoryId) {
      await this.assertExpenseCategory(userId, dto.categoryId);
    }
    try {
      return await this.prisma.budget.update({
        where: { id },
        data: {
          ...(dto.amount !== undefined && { amount: dto.amount }),
          ...(dto.month !== undefined && { month: dto.month }),
          ...(dto.year !== undefined && { year: dto.year }),
          ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
        },
        include: includeCategory,
      });
    } catch (error) {
      throw this.translateUniqueError(error);
    }
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findOne(userId, id);
    await this.prisma.budget.delete({ where: { id } });
  }

  /** Garante que a categoria pertence ao usuário e é de despesa. */
  private async assertExpenseCategory(userId: string, categoryId: string) {
    const category = await this.prisma.category.findFirst({
      where: { id: categoryId, userId },
      select: { type: true },
    });
    if (!category) {
      throw new NotFoundException('Categoria não encontrada');
    }
    if (category.type !== TransactionType.EXPENSE) {
      throw new BadRequestException(
        'Orçamentos só podem ser criados para categorias de despesa',
      );
    }
  }

  /** Intervalo [início do mês, início do mês seguinte) em UTC. */
  private monthRange(month: number, year: number) {
    return {
      gte: new Date(Date.UTC(year, month - 1, 1)),
      lt: new Date(Date.UTC(year, month, 1)),
    };
  }

  private translateUniqueError(error: unknown): unknown {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return new ConflictException(
        'Já existe um orçamento para essa categoria neste mês/ano',
      );
    }
    return error;
  }
}
