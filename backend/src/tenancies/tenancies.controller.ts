import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { TenanciesService } from './tenancies.service';
import {
  CreateTenancyDto,
  UpdateTenancyDto,
  RecordPaymentDto,
  AddDocumentDto,
  RenewTenancyDto,
  TenancyQueryDto,
} from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('tenancies')
export class TenanciesController {
  constructor(private tenanciesService: TenanciesService) {}

  @Post()
  async create(@Body() dto: CreateTenancyDto, @CurrentUser('id') userId: string) {
    return this.tenanciesService.create(dto, userId);
  }

  @Get()
  async findAll(@Query() query: TenancyQueryDto, @CurrentUser('id') userId: string) {
    return this.tenanciesService.findAll(query, userId);
  }

  @Get('my')
  async getMyTenancies(@CurrentUser('id') userId: string) {
    return this.tenanciesService.getMyTenancies(userId);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.tenanciesService.findOne(id, userId);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTenancyDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.tenanciesService.update(id, dto, userId);
  }

  @Post(':id/payments')
  async recordPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordPaymentDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.tenanciesService.recordPayment(id, dto, userId);
  }

  @Post(':id/documents')
  async addDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddDocumentDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.tenanciesService.addDocument(id, dto, userId);
  }

  @Delete(':id/documents/:documentId')
  async removeDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.tenanciesService.removeDocument(id, documentId, userId);
  }

  @Post(':id/terminate')
  async terminate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.tenanciesService.terminate(id, userId);
  }

  @Post(':id/renew')
  async renew(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RenewTenancyDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.tenanciesService.renew(id, dto.newEndDate, dto.additionalDue, userId);
  }
}
