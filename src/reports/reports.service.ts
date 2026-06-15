import { Injectable } from '@nestjs/common';
import { Prisma, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { QueryByCategoryDto } from './dto/query-by-category.dto';
import { QueryReportDto } from './dto/query-report.dto';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Resumo mensal: total de receitas, despesas e saldo do período. */
  async summary(userId: string, { month, year }: QueryReportDto) {
    const grouped = await this.prisma.transaction.groupBy({
      by: ['type'],
      where: { userId, date: this.monthRange(month, year) },
      _sum: { amount: true },
    });

    const sumOf = (type: TransactionType) => {
      const found = grouped.find((g) => g.type === type);
      return found?._sum.amount ?? new Prisma.Decimal(0);
    };

    const income = sumOf(TransactionType.INCOME);
    const expense = sumOf(TransactionType.EXPENSE);

    return {
      month,
      year,
      income: income.toNumber(),
      expense: expense.toNumber(),
      balance: income.minus(expense).toNumber(),
    };
  }

  /** Total por categoria no período (ótimo para gráfico de pizza). */
  async byCategory(userId: string, { month, year, type }: QueryByCategoryDto) {
    const grouped = await this.prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        date: this.monthRange(month, year),
        ...(type ? { type } : {}),
      },
      _sum: { amount: true },
      orderBy: { _sum: { amount: 'desc' } },
    });

    const categoryIds = grouped
      .map((g) => g.categoryId)
      .filter((id): id is string => id !== null);

    const categories = await this.prisma.category.findMany({
      where: { id: { in: categoryIds } },
      select: { id: true, name: true, color: true, type: true },
    });
    const byId = new Map(categories.map((c) => [c.id, c]));

    return grouped.map((item) => {
      const category = item.categoryId ? byId.get(item.categoryId) : undefined;
      return {
        categoryId: item.categoryId,
        name: category?.name ?? 'Sem categoria',
        color: category?.color ?? null,
        type: category?.type ?? null,
        total: (item._sum.amount ?? new Prisma.Decimal(0)).toNumber(),
      };
    });
  }

  /** Intervalo [início do mês, início do mês seguinte) em UTC. */
  private monthRange(month: number, year: number) {
    return {
      gte: new Date(Date.UTC(year, month - 1, 1)),
      lt: new Date(Date.UTC(year, month, 1)),
    };
  }
}
