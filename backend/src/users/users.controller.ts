import {
  Controller,
  Get,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  ParseIntPipe,
  DefaultValuePipe,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { UpdateUserDto, AdminUpdateUserDto, UpdatePreferencesDto } from './dto';
import { CurrentUser } from '../common/decorators';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';

@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Put('profile')
  async updateProfile(@CurrentUser('id') userId: string, @Body() dto: UpdateUserDto) {
    return this.usersService.updateProfile(userId, dto);
  }

  @Patch('preferences')
  async updatePreferences(@CurrentUser('id') userId: string, @Body() dto: UpdatePreferencesDto) {
    return this.usersService.updatePreferences(userId, dto);
  }

  @Get()
  @UseGuards(SuperAdminGuard)
  async findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ) {
    return this.usersService.findAll(page, limit, search);
  }

  @Get(':id')
  @UseGuards(SuperAdminGuard)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.findOne(id);
  }

  @Put(':id/admin')
  @UseGuards(SuperAdminGuard)
  async adminUpdate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateUserDto,
    @CurrentUser('sessionOwnerId') adminId: string,
  ) {
    return this.usersService.adminUpdate(id, dto, adminId);
  }

  @Put(':id/verify')
  async verify(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') effectiveUserId: string,
    @CurrentUser('canManagePlatform') canManagePlatform: boolean,
  ) {
    return this.usersService.verifyWithAuthorization(id, { effectiveUserId, canManagePlatform });
  }

  @Delete(':id')
  @UseGuards(SuperAdminGuard)
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sessionOwnerId') adminId: string,
  ) {
    return this.usersService.delete(id, adminId);
  }
}
