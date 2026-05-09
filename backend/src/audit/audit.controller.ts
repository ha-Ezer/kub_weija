import { Controller, Get, Query, Param, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AuditService } from './audit.service';
import { AuditQueryDto } from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('audit')
export class AuditController {
  constructor(private auditService: AuditService) {}

  @Get()
  async findAll(@Query() query: AuditQueryDto, @CurrentUser('id') userId: string) {
    return this.auditService.findAll(query, userId);
  }

  @Get('export')
  async exportCsv(
    @Query() query: AuditQueryDto,
    @CurrentUser('id') userId: string,
    @Res({ passthrough: false }) res: Response,
  ) {
    const csv = await this.auditService.exportCsv(query, userId);
    const filename = `audit_logs_${new Date().toISOString().split('T')[0]}.csv`;

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }

  @Get('entity/:type/:id')
  async getEntityHistory(
    @Param('type') type: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.auditService.getEntityHistory(type, id, userId);
  }
}
