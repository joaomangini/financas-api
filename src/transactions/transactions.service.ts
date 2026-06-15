import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Transaction, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { ImportTransactionsDto } from './dto/import-transactions.dto';
import { QueryTransactionDto } from './dto/query-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';

const includeRelations = {
  account: { select: { id: true, name: true, type: true } },
  category: { select: { id: true, name: true, color: true } },
} satisfies Prisma.TransactionInclude;

@Injectable()
export class TransactionsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    userId: string,
    dto: CreateTransactionDto,
  ): Promise<Transaction> {
    await this.assertAccount(userId, dto.accountId);
    if (dto.categoryId) {
      await this.assertCategory(userId, dto.categoryId, dto.type);
    }

    return this.prisma.transaction.create({
      data: {
        description: dto.description,
        amount: dto.amount,
        type: dto.type,
        date: dto.date ? new Date(dto.date) : new Date(),
        userId,
        accountId: dto.accountId,
        categoryId: dto.categoryId ?? null,
      },
      include: includeRelations,
    });
  }

  /**
   * Importa várias transações de um CSV para uma conta. Cada linha é validada
   * individualmente: as válidas são criadas e as inválidas voltam no relatório
   * de erros (importação parcial, não tudo-ou-nada). Categorias são resolvidas
   * por nome + tipo. Cabeçalho obrigatório: description, amount, type.
   */
  async importCsv(userId: string, dto: ImportTransactionsDto) {
    await this.assertAccount(userId, dto.accountId);

    const rows = parseCsv(dto.csv);
    if (rows.length === 0) {
      throw new BadRequestException('CSV vazio');
    }

    const header = rows[0].map((h) => h.trim().toLowerCase());
    const idx = {
      description: header.indexOf('description'),
      amount: header.indexOf('amount'),
      type: header.indexOf('type'),
      date: header.indexOf('date'),
      category: header.indexOf('category'),
    };
    if (idx.description < 0 || idx.amount < 0 || idx.type < 0) {
      throw new BadRequestException(
        'Cabeçalho do CSV deve conter ao menos: description, amount, type',
      );
    }

    // Categorias do usuário em 1 consulta, indexadas por nome+tipo.
    const categories = await this.prisma.category.findMany({
      where: { userId },
      select: { id: true, name: true, type: true },
    });
    const catByKey = new Map(
      categories.map((c) => [`${c.name.toLowerCase()}|${c.type}`, c.id]),
    );

    const toCreate: Prisma.TransactionCreateManyInput[] = [];
    const errors: { line: number; message: string }[] = [];

    for (let i = 1; i < rows.length; i++) {
      const line = i + 1; // linha real no arquivo (cabeçalho = linha 1)
      const cols = rows[i];
      const get = (n: number) => (n >= 0 ? (cols[n] ?? '').trim() : '');

      const description = get(idx.description);
      const amountRaw = get(idx.amount);
      const typeRaw = get(idx.type).toUpperCase();
      const dateRaw = get(idx.date);
      const categoryName = get(idx.category);

      if (!description) {
        errors.push({ line, message: 'descrição vazia' });
        continue;
      }
      if (!/^\d+(\.\d{1,2})?$/.test(amountRaw) || Number(amountRaw) <= 0) {
        errors.push({ line, message: `valor inválido: "${amountRaw}"` });
        continue;
      }
      if (
        typeRaw !== TransactionType.INCOME &&
        typeRaw !== TransactionType.EXPENSE
      ) {
        errors.push({
          line,
          message: `tipo inválido: "${typeRaw}" (use INCOME ou EXPENSE)`,
        });
        continue;
      }
      const type = typeRaw as TransactionType;

      let date = new Date();
      if (dateRaw) {
        const parsed = new Date(dateRaw);
        if (Number.isNaN(parsed.getTime())) {
          errors.push({ line, message: `data inválida: "${dateRaw}"` });
          continue;
        }
        date = parsed;
      }

      let categoryId: string | null = null;
      if (categoryName) {
        const found = catByKey.get(`${categoryName.toLowerCase()}|${type}`);
        if (!found) {
          errors.push({
            line,
            message: `categoria "${categoryName}" (${type}) não encontrada`,
          });
          continue;
        }
        categoryId = found;
      }

      toCreate.push({
        description,
        amount: Number(amountRaw),
        type,
        date,
        userId,
        accountId: dto.accountId,
        categoryId,
      });
    }

    if (toCreate.length > 0) {
      await this.prisma.transaction.createMany({ data: toCreate });
    }

    return { created: toCreate.length, failed: errors.length, errors };
  }

  findAll(userId: string, query: QueryTransactionDto) {
    const where: Prisma.TransactionWhereInput = {
      userId,
      ...(query.type ? { type: query.type } : {}),
      ...(query.accountId ? { accountId: query.accountId } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    };

    if (query.from || query.to) {
      where.date = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }

    return this.prisma.transaction.findMany({
      where,
      include: includeRelations,
      orderBy: { date: 'desc' },
    });
  }

  async findOne(userId: string, id: string) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId },
      include: includeRelations,
    });
    if (!transaction) {
      throw new NotFoundException('Transação não encontrada');
    }
    return transaction;
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateTransactionDto,
  ): Promise<Transaction> {
    const current = await this.findOne(userId, id);

    if (dto.accountId) {
      await this.assertAccount(userId, dto.accountId);
    }
    if (dto.categoryId) {
      const type = dto.type ?? current.type;
      await this.assertCategory(userId, dto.categoryId, type);
    }

    return this.prisma.transaction.update({
      where: { id },
      data: {
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.amount !== undefined && { amount: dto.amount }),
        ...(dto.type !== undefined && { type: dto.type }),
        ...(dto.date !== undefined && { date: new Date(dto.date) }),
        ...(dto.accountId !== undefined && { accountId: dto.accountId }),
        ...(dto.categoryId !== undefined && { categoryId: dto.categoryId }),
      },
      include: includeRelations,
    });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findOne(userId, id);
    await this.prisma.transaction.delete({ where: { id } });
  }

  /** Garante que a conta existe e pertence ao usuário. */
  private async assertAccount(userId: string, accountId: string) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, userId },
      select: { id: true },
    });
    if (!account) {
      throw new NotFoundException('Conta não encontrada');
    }
  }

  /** Garante que a categoria pertence ao usuário e tem o mesmo tipo da transação. */
  private async assertCategory(
    userId: string,
    categoryId: string,
    type: TransactionType,
  ) {
    const category = await this.prisma.category.findFirst({
      where: { id: categoryId, userId },
      select: { id: true, type: true },
    });
    if (!category) {
      throw new NotFoundException('Categoria não encontrada');
    }
    if (category.type !== type) {
      throw new BadRequestException(
        'O tipo da categoria não corresponde ao tipo da transação',
      );
    }
  }
}

/**
 * Parser de CSV simples e correto: respeita campos entre aspas duplas
 * (que podem conter vírgulas e quebras de linha) e aspas escapadas ("").
 * Retorna uma matriz de linhas x colunas, ignorando linhas vazias.
 */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let field = '';
  let row: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }
  // último campo/linha (arquivo sem quebra de linha final)
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((f) => f.trim() !== ''));
}
