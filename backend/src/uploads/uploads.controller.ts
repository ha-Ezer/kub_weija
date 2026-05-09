import { Controller, Post, Delete, Body } from '@nestjs/common';
import { UploadsService } from './uploads.service';
import { CurrentUser } from '../common/decorators';
import { PresignedUploadDto, DeleteUploadedFileDto } from './dto';

@Controller('uploads')
export class UploadsController {
  constructor(private uploadsService: UploadsService) {}

  @Post('presigned-url')
  async getPresignedUrl(
    @Body() body: PresignedUploadDto,
    @CurrentUser('id') _userId: string,
  ) {
    return this.uploadsService.getPresignedUploadUrl(
      body.folder,
      body.filename,
      body.contentType,
    );
  }

  @Delete()
  async deleteFile(@Body() body: DeleteUploadedFileDto, @CurrentUser('id') _userId: string) {
    await this.uploadsService.deleteFile(body.fileUrl);
    return { message: 'File deleted' };
  }
}
