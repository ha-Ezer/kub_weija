import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { AgentService } from './agent.service';
import { CurrentUser } from '../common/decorators';

@Controller('agent')
export class AgentController {
  constructor(private agentService: AgentService) {}

  @Get('dashboard')
  async getDashboard(@CurrentUser('id') userId: string) {
    return this.agentService.getDashboard(userId);
  }

  @Get('bids/grouped')
  async getBidsGrouped(@CurrentUser('id') userId: string) {
    return this.agentService.getBidsGrouped(userId);
  }

  @Get('commissions')
  async getCommissionHistory(
    @CurrentUser('id') userId: string,
    @Query('year') year?: string,
  ) {
    return this.agentService.getCommissionHistory(
      userId,
      year ? Number(year) : undefined,
    );
  }

  @Get('performance')
  async getPerformanceMetrics(@CurrentUser('id') userId: string) {
    return this.agentService.getPerformanceMetrics(userId);
  }

  @Get('searches')
  async getSavedSearches(@CurrentUser('id') userId: string) {
    return this.agentService.getSavedSearches(userId);
  }

  @Post('searches')
  async saveSearch(
    @CurrentUser('id') userId: string,
    @Body() body: { name: string; filters: Record<string, unknown> },
  ) {
    return this.agentService.saveSearch(userId, body.name, body.filters);
  }

  @Delete('searches/:id')
  async deleteSavedSearch(
    @CurrentUser('id') userId: string,
    @Param('id') searchId: string,
  ) {
    return this.agentService.deleteSavedSearch(userId, searchId);
  }
}
