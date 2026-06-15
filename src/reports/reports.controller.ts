import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { QueryByCategoryDto } from './dto/query-by-category.dto';
import { QueryReportDto } from './dto/query-report.dto';
import { ReportsService } from './reports.service';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  summary(@CurrentUser('id') userId: string, @Query() query: QueryReportDto) {
    return this.reports.summary(userId, query);
  }

  @Get('by-category')
  byCategory(
    @CurrentUser('id') userId: string,
    @Query() query: QueryByCategoryDto,
  ) {
    return this.reports.byCategory(userId, query);
  }
}
