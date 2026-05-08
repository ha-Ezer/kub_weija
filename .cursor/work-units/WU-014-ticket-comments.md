# WU-014: Ticket Comments & Attachments

## Objective
Add commenting and file attachment functionality to tickets for communication between tenants and property managers.

## Prerequisites
- WU-013 completed (Tickets module)

## Context
Comments allow back-and-forth communication on tickets. Attachments can be added at ticket creation or via comments (e.g., photos of damage).

---

## Step-by-Step Instructions

### Step 1: Create comment DTOs

Create file: `backend/src/tickets/dto/create-comment.dto.ts`

```typescript
import { IsString, IsOptional, IsArray } from 'class-validator';

export class CreateCommentDto {
  @IsString()
  content: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachments?: string[];
}
```

Update `backend/src/tickets/dto/index.ts`:

```typescript
export * from './create-ticket.dto';
export * from './update-ticket.dto';
export * from './ticket-query.dto';
export * from './create-comment.dto';
```

### Step 2: Add comment methods to tickets service

Add to `backend/src/tickets/tickets.service.ts`:

```typescript
/**
 * Add comment to ticket
 */
async addComment(
  ticketId: string,
  dto: CreateCommentDto,
  userId: string,
) {
  const ticket = await this.prisma.ticket.findUnique({
    where: { id: ticketId },
    include: { room: { include: { property: true } } },
  });

  if (!ticket) {
    throw new NotFoundException('Ticket not found');
  }

  await this.verifyTicketAccess(ticket.room, userId, 'view');

  const comment = await this.prisma.ticketComment.create({
    data: {
      ticketId,
      authorId: userId,
      content: dto.content,
      attachments: dto.attachments || [],
    },
    include: {
      author: { select: { id: true, fullName: true, avatarUrl: true } },
    },
  });

  return comment;
}

/**
 * Get comments for ticket
 */
async getComments(ticketId: string, userId: string) {
  const ticket = await this.prisma.ticket.findUnique({
    where: { id: ticketId },
    include: { room: { include: { property: true } } },
  });

  if (!ticket) {
    throw new NotFoundException('Ticket not found');
  }

  await this.verifyTicketAccess(ticket.room, userId, 'view');

  const comments = await this.prisma.ticketComment.findMany({
    where: { ticketId },
    orderBy: { createdAt: 'asc' },
    include: {
      author: { select: { id: true, fullName: true, avatarUrl: true } },
    },
  });

  return comments;
}

/**
 * Delete comment
 */
async deleteComment(
  ticketId: string,
  commentId: string,
  userId: string,
) {
  const comment = await this.prisma.ticketComment.findUnique({
    where: { id: commentId },
    include: {
      ticket: { include: { room: { include: { property: true } } } },
    },
  });

  if (!comment || comment.ticketId !== ticketId) {
    throw new NotFoundException('Comment not found');
  }

  // Only author or property owner can delete
  const user = await this.prisma.user.findUnique({ where: { id: userId } });
  
  if (!user?.isSuperAdmin && comment.authorId !== userId) {
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: comment.ticket.room.property.organizationId,
          userId,
        },
      },
    });

    if (membership?.role !== Role.PROPERTY_OWNER) {
      throw new ForbiddenException('You cannot delete this comment');
    }
  }

  await this.prisma.ticketComment.delete({
    where: { id: commentId },
  });

  return { message: 'Comment deleted successfully' };
}

/**
 * Add attachment to ticket
 */
async addAttachment(
  ticketId: string,
  fileUrl: string,
  userId: string,
) {
  const ticket = await this.prisma.ticket.findUnique({
    where: { id: ticketId },
    include: { room: { include: { property: true } } },
  });

  if (!ticket) {
    throw new NotFoundException('Ticket not found');
  }

  await this.verifyTicketAccess(ticket.room, userId, 'update');

  const updatedAttachments = [...(ticket.attachments as string[]), fileUrl];

  const updated = await this.prisma.ticket.update({
    where: { id: ticketId },
    data: { attachments: updatedAttachments },
  });

  return updated;
}

/**
 * Remove attachment from ticket
 */
async removeAttachment(
  ticketId: string,
  fileUrl: string,
  userId: string,
) {
  const ticket = await this.prisma.ticket.findUnique({
    where: { id: ticketId },
    include: { room: { include: { property: true } } },
  });

  if (!ticket) {
    throw new NotFoundException('Ticket not found');
  }

  await this.verifyTicketAccess(ticket.room, userId, 'update');

  const updatedAttachments = (ticket.attachments as string[]).filter(
    (a) => a !== fileUrl,
  );

  const updated = await this.prisma.ticket.update({
    where: { id: ticketId },
    data: { attachments: updatedAttachments },
  });

  return updated;
}
```

### Step 3: Add comment endpoints to controller

Add to `backend/src/tickets/tickets.controller.ts`:

```typescript
import { CreateCommentDto } from './dto';

// Add these endpoints:

@Post(':id/comments')
async addComment(
  @Param('id', ParseUUIDPipe) id: string,
  @Body() dto: CreateCommentDto,
  @CurrentUser('id') userId: string,
) {
  return this.ticketsService.addComment(id, dto, userId);
}

@Get(':id/comments')
async getComments(
  @Param('id', ParseUUIDPipe) id: string,
  @CurrentUser('id') userId: string,
) {
  return this.ticketsService.getComments(id, userId);
}

@Delete(':id/comments/:commentId')
async deleteComment(
  @Param('id', ParseUUIDPipe) id: string,
  @Param('commentId', ParseUUIDPipe) commentId: string,
  @CurrentUser('id') userId: string,
) {
  return this.ticketsService.deleteComment(id, commentId, userId);
}

@Post(':id/attachments')
async addAttachment(
  @Param('id', ParseUUIDPipe) id: string,
  @Body('fileUrl') fileUrl: string,
  @CurrentUser('id') userId: string,
) {
  return this.ticketsService.addAttachment(id, fileUrl, userId);
}

@Delete(':id/attachments')
async removeAttachment(
  @Param('id', ParseUUIDPipe) id: string,
  @Body('fileUrl') fileUrl: string,
  @CurrentUser('id') userId: string,
) {
  return this.ticketsService.removeAttachment(id, fileUrl, userId);
}
```

### Step 4: Create file upload module (for Cloudflare R2)

Create file: `backend/src/uploads/uploads.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { UploadsController } from './uploads.controller';
import { UploadsService } from './uploads.service';

@Module({
  controllers: [UploadsController],
  providers: [UploadsService],
  exports: [UploadsService],
})
export class UploadsModule {}
```

Create file: `backend/src/uploads/uploads.service.ts`

```typescript
import { Injectable } from '@nestjs/common';
import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class UploadsService {
  private s3Client: S3Client;
  private bucket: string;
  private publicUrl: string;

  constructor() {
    // R2 configuration
    this.s3Client = new S3Client({
      region: 'auto',
      endpoint: process.env.R2_ENDPOINT,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
      },
    });

    this.bucket = process.env.R2_BUCKET || 'tenancy360';
    this.publicUrl = process.env.R2_PUBLIC_URL || '';
  }

  /**
   * Generate presigned URL for upload
   */
  async getPresignedUploadUrl(
    folder: string,
    filename: string,
    contentType: string,
  ): Promise<{ uploadUrl: string; fileUrl: string }> {
    const key = `${folder}/${uuidv4()}-${filename}`;

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(this.s3Client, command, {
      expiresIn: 3600, // 1 hour
    });

    const fileUrl = `${this.publicUrl}/${key}`;

    return { uploadUrl, fileUrl };
  }

  /**
   * Delete file from storage
   */
  async deleteFile(fileUrl: string): Promise<void> {
    const key = fileUrl.replace(`${this.publicUrl}/`, '');

    const command = new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: key,
    });

    await this.s3Client.send(command);
  }
}
```

Create file: `backend/src/uploads/uploads.controller.ts`

```typescript
import { Controller, Post, Delete, Body } from '@nestjs/common';
import { UploadsService } from './uploads.service';
import { CurrentUser } from '../common/decorators';

@Controller('uploads')
export class UploadsController {
  constructor(private uploadsService: UploadsService) {}

  @Post('presigned-url')
  async getPresignedUrl(
    @Body() body: { folder: string; filename: string; contentType: string },
    @CurrentUser('id') userId: string,
  ) {
    // Validate folder (only allow specific folders)
    const allowedFolders = ['tickets', 'tenancies', 'properties', 'avatars'];
    
    if (!allowedFolders.includes(body.folder)) {
      throw new Error('Invalid upload folder');
    }

    return this.uploadsService.getPresignedUploadUrl(
      body.folder,
      body.filename,
      body.contentType,
    );
  }

  @Delete()
  async deleteFile(
    @Body('fileUrl') fileUrl: string,
    @CurrentUser('id') userId: string,
  ) {
    // TODO: Add authorization check (user must own the file)
    await this.uploadsService.deleteFile(fileUrl);
    return { message: 'File deleted' };
  }
}
```

Create file: `backend/src/uploads/index.ts`

```typescript
export * from './uploads.module';
export * from './uploads.service';
```

### Step 5: Install AWS SDK

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner uuid
npm install -D @types/uuid
```

### Step 6: Update .env.example

Add to `backend/.env.example`:

```env
# Cloudflare R2 Configuration
R2_ENDPOINT=https://xxxx.r2.cloudflarestorage.com
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=tenancy360
R2_PUBLIC_URL=https://cdn.yourdomain.com
```

### Step 7: Update app.module.ts

Add UploadsModule to imports.

---

## Upload Flow

### Frontend Upload Flow

```typescript
// 1. Request presigned URL
const { uploadUrl, fileUrl } = await api.post('/uploads/presigned-url', {
  folder: 'tickets',
  filename: 'damage-photo.jpg',
  contentType: 'image/jpeg',
});

// 2. Upload directly to R2
await fetch(uploadUrl, {
  method: 'PUT',
  body: file,
  headers: { 'Content-Type': file.type },
});

// 3. Save fileUrl to ticket/comment
await api.post(`/tickets/${ticketId}/attachments`, { fileUrl });
```

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/tickets/:id/comments` | Member | Add comment |
| GET | `/api/tickets/:id/comments` | Member | List comments |
| DELETE | `/api/tickets/:id/comments/:cid` | Author/Owner | Delete comment |
| POST | `/api/tickets/:id/attachments` | Member | Add attachment |
| DELETE | `/api/tickets/:id/attachments` | Member | Remove attachment |
| POST | `/api/uploads/presigned-url` | User | Get upload URL |
| DELETE | `/api/uploads` | User | Delete file |

---

## Acceptance Criteria

- [ ] Comments can be added to tickets
- [ ] Comments support attachments
- [ ] Authors can delete their own comments
- [ ] Owners can delete any comment
- [ ] Attachments uploaded via presigned URLs
- [ ] Files stored in Cloudflare R2

---

## Next Work Unit

Proceed to **WU-015: Notifications Module - Email**
