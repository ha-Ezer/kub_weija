import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { InvitesService } from './invites.service';
import { CreateInviteDto, InviteTenantDto } from './dto';
import { CurrentUser, Public } from '../common/decorators';

@Controller('invites')
export class InvitesController {
  constructor(private invitesService: InvitesService) {}

  @Post()
  async create(@Body() dto: CreateInviteDto, @CurrentUser('id') userId: string) {
    return this.invitesService.create(dto, userId);
  }

  @Post('tenant')
  async inviteTenant(@Body() dto: InviteTenantDto, @CurrentUser('id') userId: string) {
    return this.invitesService.inviteTenant(dto, userId);
  }

  @Public()
  @Get('token/:token')
  async findByToken(@Param('token') token: string) {
    return this.invitesService.getPublicInvitePreview(token);
  }

  @Post('token/:token/accept')
  async accept(@Param('token') token: string, @CurrentUser('id') userId: string) {
    return this.invitesService.accept(token, userId);
  }

  @Post('tenant/:token/accept')
  async acceptTenantInvite(@Param('token') token: string, @CurrentUser('id') userId: string) {
    return this.invitesService.accept(token, userId);
  }

  @Get('organization/:organizationId')
  async findAllForOrganization(
    @Param('organizationId', ParseUUIDPipe) organizationId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.invitesService.findAllForOrganization(organizationId, userId);
  }

  @Post(':id/resend')
  async resend(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.invitesService.resend(id, userId);
  }

  @Delete(':id')
  async revoke(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.invitesService.revoke(id, userId);
  }
}
