import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { BidsService } from './bids.service';
import { CreateBidDto, UpdateBidDto, BidQueryDto, ConfirmWinnerDto } from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('bids')
export class BidsController {
  constructor(private bidsService: BidsService) {}

  @Post()
  async create(@Body() dto: CreateBidDto, @CurrentUser('id') userId: string) {
    return this.bidsService.create(dto, userId);
  }

  @Get('my')
  async findMyBids(
    @CurrentUser('id') userId: string,
    @Query() query: BidQueryDto,
  ) {
    return this.bidsService.findMyBids(userId, query);
  }

  @Get('agent/commissions')
  async getAgentCommissions(@CurrentUser('id') userId: string) {
    return this.bidsService.getAgentCommissions(userId);
  }

  @Get('vacancy/:vacancyAdId')
  async findAllForVacancy(
    @Param('vacancyAdId', ParseUUIDPipe) vacancyAdId: string,
    @CurrentUser('id') userId: string,
    @Query() query: BidQueryDto,
  ) {
    return this.bidsService.findAllForVacancy(vacancyAdId, userId, query);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBidDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.bidsService.update(id, dto, userId);
  }

  @Post(':id/withdraw')
  async withdraw(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.bidsService.withdraw(id, userId);
  }

  @Post(':id/accept')
  async accept(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.bidsService.accept(id, userId);
  }

  @Post(':id/reject')
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Body() body: { reason?: string },
  ) {
    return this.bidsService.reject(id, userId, body?.reason);
  }

  @Post(':id/confirm-winner')
  async confirmWinner(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Body() dto: ConfirmWinnerDto,
  ) {
    return this.bidsService.confirmWinner(id, userId, dto);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.bidsService.findOne(id, userId);
  }
}
