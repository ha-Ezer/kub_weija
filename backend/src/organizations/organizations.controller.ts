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
  ParseEnumPipe,
} from '@nestjs/common';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto, UpdateOrganizationDto, AddMemberDto } from './dto';
import { CurrentUser, type CurrentUserPayload } from '../common/decorators';
import { Role } from '@prisma/client';

@Controller('organizations')
export class OrganizationsController {
  constructor(private organizationsService: OrganizationsService) {}

  @Post()
  async create(@Body() dto: CreateOrganizationDto, @CurrentUser('id') userId: string) {
    return this.organizationsService.create(dto, userId);
  }

  @Get()
  async findAll(@CurrentUser() user: CurrentUserPayload) {
    return this.organizationsService.findAllForUser(user.id, user.canManagePlatform);
  }

  /** Whether an organization slug is already taken (derived client-side from display name). */
  @Get('check-slug')
  async checkSlug(@Query('slug') slug: string) {
    const s = typeof slug === 'string' ? slug.trim() : '';
    if (!s) return { taken: false };
    return { taken: await this.organizationsService.isSlugTaken(s) };
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.organizationsService.findOne(id, userId);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrganizationDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.update(id, dto, userId);
  }

  @Post(':id/members')
  async addMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddMemberDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.addMember(id, dto, userId);
  }

  @Put(':id/members/:memberId/role')
  async updateMemberRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body('role', new ParseEnumPipe(Role)) role: Role,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.updateMemberRole(id, memberId, role, userId);
  }

  @Delete(':id/members/:memberId')
  async removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.removeMember(id, memberId, userId);
  }

  @Delete(':id')
  async delete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.organizationsService.delete(id, userId);
  }
}
