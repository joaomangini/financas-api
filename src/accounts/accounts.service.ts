import { Injectable, NotFoundException } from '@nestjs/common';
import { Account, Prisma, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';

interface TypeSum {
  type: TransactionType;
  _sum: { amount: Prisma.Decimal | null };
}

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  create(userId: string, dto: CreateAccountDto): Promise<Account> {
    return this.prisma.account.create({
      data: {
        name: dto.name,
        type: dto.type,
        initialBalance: dto.initialBalance ?? 0,
        userId,
      },
    });
  }

  async findAll(userId: string) {
    const accounts = await this.prisma.account.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });

    // Soma das transações por conta e tipo (1 query para todas as contas).
    const sums = await this.prisma.transaction.groupBy({
      by: ['accountId', 'type'],
      where: { userId },
      _sum: { amount: true },
    });

    return accounts.map((account) => {
      const accountSums = sums.filter((s) => s.accountId === account.id);
      return {
        ...account,
        balance: this.computeBalance(account.initialBalance, accountSums),
      };
    });
  }

  async findOne(userId: string, id: string) {
    const account = await this.prisma.account.findFirst({
      where: { id, userId },
    });
    if (!account) {
      throw new NotFoundException('Conta não encontrada');
    }

    const sums = await this.prisma.transaction.groupBy({
      by: ['type'],
      where: { userId, accountId: id },
      _sum: { amount: true },
    });

    return {
      ...account,
      balance: this.computeBalance(account.initialBalance, sums),
    };
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateAccountDto,
  ): Promise<Account> {
    await this.ensureOwnership(userId, id);
    return this.prisma.account.update({ where: { id }, data: dto });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.ensureOwnership(userId, id);
    await this.prisma.account.delete({ where: { id } });
  }

  private async ensureOwnership(userId: string, id: string): Promise<void> {
    const account = await this.prisma.account.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!account) {
      throw new NotFoundException('Conta não encontrada');
    }
  }

  /** Saldo = saldo inicial + receitas - despesas. */
  private computeBalance(
    initialBalance: Prisma.Decimal,
    sums: TypeSum[],
  ): number {
    let balance = new Prisma.Decimal(initialBalance);
    for (const item of sums) {
      const amount = item._sum.amount ?? new Prisma.Decimal(0);
      balance =
        item.type === TransactionType.INCOME
          ? balance.plus(amount)
          : balance.minus(amount);
    }
    return balance.toNumber();
  }
}
