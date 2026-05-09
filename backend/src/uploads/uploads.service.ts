import { Injectable, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';

@Injectable()
export class UploadsService {
  constructor(private readonly config: ConfigService) {}

  private getR2Context(): { client: S3Client; bucket: string; publicUrl: string } {
    const endpoint = this.config.get<string>('R2_ENDPOINT')?.trim();
    const accessKeyId = this.config.get<string>('R2_ACCESS_KEY_ID')?.trim();
    const secretAccessKey = this.config.get<string>('R2_SECRET_ACCESS_KEY')?.trim();
    const bucket = this.config.get<string>('R2_BUCKET', 'tenancy360');
    const publicUrl = (this.config.get<string>('R2_PUBLIC_URL') ?? '').replace(/\/$/, '');

    if (!endpoint || !accessKeyId || !secretAccessKey) {
      throw new BadRequestException(
        'File uploads are not configured (set R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)',
      );
    }

    const client = new S3Client({
      region: 'auto',
      endpoint,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });

    return { client, bucket, publicUrl };
  }

  async getPresignedUploadUrl(
    folder: string,
    filename: string,
    contentType: string,
  ): Promise<{ uploadUrl: string; fileUrl: string }> {
    const { client, bucket, publicUrl } = this.getR2Context();
    if (!publicUrl) {
      throw new BadRequestException('R2_PUBLIC_URL is required for presigned uploads');
    }

    const safeName = filename.replace(/^.*[/\\]/, '');
    const key = `${folder}/${randomUUID()}-${safeName}`;

    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(client, command, { expiresIn: 3600 });
    const fileUrl = `${publicUrl}/${key}`;

    return { uploadUrl, fileUrl };
  }

  async deleteFile(fileUrl: string): Promise<void> {
    const { client, bucket, publicUrl } = this.getR2Context();
    if (!publicUrl) {
      throw new BadRequestException('R2_PUBLIC_URL is required to delete objects');
    }

    const prefix = `${publicUrl}/`;
    if (!fileUrl.startsWith(prefix)) {
      throw new BadRequestException('File URL does not match configured public origin');
    }

    const key = fileUrl.slice(prefix.length);
    if (!key) {
      throw new BadRequestException('Invalid file key');
    }

    await client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );
  }
}
