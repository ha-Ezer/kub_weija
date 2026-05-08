# WU-011: Tenancies Module

## Objective
Create the tenancies module for managing room occupancy records with financial tracking.

## Prerequisites
- WU-009 completed (Rooms module)

## Context
Tenancies are time-bounded occupancy records linking tenants to rooms. They track:
- Lease period (start/end dates)
- Financial data (rent, payments, balance)
- Status (active, expiring, expired, terminated)
- Documents (leases, IDs)

---

## Step-by-Step Instructions

### Step 1: Create tenancies module structure

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/tenancies/dto
```

### Step 2: Create tenancy DTOs

Create file: `backend/src/tenancies/dto/create-tenancy.dto.ts`

```typescript
import {
  IsUUID,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateTenancyDto {
  @IsUUID()
  roomId: string;

  @IsUUID()
  tenantId: string;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsNumber()
  @Min(0)
  monthlyRent: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  deposit?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalDue?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalPaid?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  // Legacy fields for compatibility
  @IsOptional()
  @IsString()
  telNumber?: string;

  @IsOptional()
  @IsString()
  ecgMeterNo?: string;

  @IsOptional()
  @IsString()
  tenantEmail?: string;

  @IsOptional()
  @IsString()
  linkToInfo?: string;
}
```

Create file: `backend/src/tenancies/dto/update-tenancy.dto.ts`

```typescript
import {
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  IsEnum,
  Min,
} from 'class-validator';
import { TenancyStatus } from '@prisma/client';

export class UpdateTenancyDto {
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyRent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  deposit?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalDue?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalPaid?: number;

  @IsOptional()
  @IsEnum(TenancyStatus)
  status?: TenancyStatus;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  telNumber?: string;

  @IsOptional()
  @IsString()
  ecgMeterNo?: string;

  @IsOptional()
  @IsString()
  tenantEmail?: string;

  @IsOptional()
  @IsString()
  linkToInfo?: string;
}
```

Create file: `backend/src/tenancies/dto/record-payment.dto.ts`

```typescript
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class RecordPaymentDto {
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsOptional()
  @IsString()
  reference?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
```

Create file: `backend/src/tenancies/dto/add-document.dto.ts`

```typescript
import { IsString, IsEnum } from 'class-validator';

export enum DocumentType {
  LEASE = 'lease',
  ID = 'id',
  RECEIPT = 'receipt',
  OTHER = 'other',
}

export class AddDocumentDto {
  @IsString()
  title: string;

  @IsString()
  fileUrl: string;

  @IsEnum(DocumentType)
  fileType: DocumentType;
}
```

Create file: `backend/src/tenancies/dto/index.ts`

```typescript
export * from './create-tenancy.dto';
export * from './update-tenancy.dto';
export * from './record-payment.dto';
export * from './add-document.dto';
```

### Step 3: Create tenancies service

Create file: `backend/src/tenancies/tenancies.service.ts`

```typescript
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role, TenancyStatus } from '@prisma/client';
import {
  CreateTenancyDto,
  UpdateTenancyDto,
  RecordPaymentDto,
  AddDocumentDto,
} from './dto';

@Injectable()
export class TenanciesService {
  constructor(private prisma: PrismaService) {}

  /**
   * Create a new tenancy
   */
  async create(dto: CreateTenancyDto, userId: string) {
    // Verify room exists and user has access
    const room = await this.prisma.room.findUnique({
      where: { id: dto.roomId },
      include: { property: true },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.property.id, userId);

    // Check for existing active tenancy
    const existingTenancy = await this.prisma.tenancy.findFirst({
      where: {
        roomId: dto.roomId,
        status: TenancyStatus.ACTIVE,
      },
    });

    if (existingTenancy) {
      throw new ConflictException('Room already has an active tenancy');
    }

    // Verify tenant exists
    const tenant = await this.prisma.user.findUnique({
      where: { id: dto.tenantId },
    });

    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    // Validate dates
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    if (endDate <= startDate) {
      throw new BadRequestException('End date must be after start date');
    }

    // Create tenancy
    const tenancy = await this.prisma.tenancy.create({
      data: {
        roomId: dto.roomId,
        tenantId: dto.tenantId,
        startDate,
        endDate,
        monthlyRent: dto.monthlyRent,
        deposit: dto.deposit || 0,
        totalDue: dto.totalDue || 0,
        totalPaid: dto.totalPaid || 0,
        status: TenancyStatus.ACTIVE,
        notes: dto.notes,
        telNumber: dto.telNumber,
        ecgMeterNo: dto.ecgMeterNo,
        tenantEmail: dto.tenantEmail,
        linkToInfo: dto.linkToInfo,
      },
      include: {
        room: { select: { roomNumber: true, propertyId: true } },
        tenant: { select: { id: true, fullName: true, email: true } },
      },
    });

    // Add tenant to organization if not already a member
    const property = await this.prisma.property.findUnique({
      where: { id: room.propertyId },
    });

    if (property) {
      const existingMembership = await this.prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: property.organizationId,
            userId: dto.tenantId,
          },
        },
      });

      if (!existingMembership) {
        await this.prisma.organizationMember.create({
          data: {
            organizationId: property.organizationId,
            userId: dto.tenantId,
            role: Role.TENANT,
          },
        });
      }
    }

    return this.enrichTenancy(tenancy);
  }

  /**
   * Get tenancy by ID
   */
  async findOne(tenancyId: string, userId: string) {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: {
        room: {
          select: {
            id: true,
            roomNumber: true,
            propertyId: true,
            property: {
              select: {
                id: true,
                name: true,
                organizationId: true,
                organization: { select: { currency: true } },
              },
            },
          },
        },
        tenant: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            avatarUrl: true,
          },
        },
        documents: true,
      },
    });

    if (!tenancy) {
      throw new NotFoundException('Tenancy not found');
    }

    // Verify access
    await this.verifyTenancyAccess(tenancy, userId);

    return this.enrichTenancy(tenancy);
  }

  /**
   * Update tenancy
   */
  async update(tenancyId: string, dto: UpdateTenancyDto, userId: string) {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: { room: { select: { propertyId: true } } },
    });

    if (!tenancy) {
      throw new NotFoundException('Tenancy not found');
    }

    await this.verifyPropertyAccess(tenancy.room.propertyId, userId);

    // Validate dates if provided
    if (dto.startDate || dto.endDate) {
      const startDate = dto.startDate ? new Date(dto.startDate) : tenancy.startDate;
      const endDate = dto.endDate ? new Date(dto.endDate) : tenancy.endDate;

      if (endDate <= startDate) {
        throw new BadRequestException('End date must be after start date');
      }
    }

    const updated = await this.prisma.tenancy.update({
      where: { id: tenancyId },
      data: {
        ...dto,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      },
      include: {
        room: { select: { roomNumber: true } },
        tenant: { select: { id: true, fullName: true, email: true } },
      },
    });

    return this.enrichTenancy(updated);
  }

  /**
   * Record a payment
   */
  async recordPayment(
    tenancyId: string,
    dto: RecordPaymentDto,
    userId: string,
  ) {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: { room: { select: { propertyId: true } } },
    });

    if (!tenancy) {
      throw new NotFoundException('Tenancy not found');
    }

    await this.verifyPropertyAccess(tenancy.room.propertyId, userId);

    const newTotalPaid = Number(tenancy.totalPaid) + dto.amount;

    const updated = await this.prisma.tenancy.update({
      where: { id: tenancyId },
      data: {
        totalPaid: newTotalPaid,
        notes: dto.notes
          ? `${tenancy.notes || ''}\n[Payment ${new Date().toISOString()}] ${dto.amount} - ${dto.reference || 'No ref'} - ${dto.notes}`
          : tenancy.notes,
      },
      include: {
        room: { select: { roomNumber: true } },
        tenant: { select: { id: true, fullName: true, email: true } },
      },
    });

    return this.enrichTenancy(updated);
  }

  /**
   * Add document to tenancy
   */
  async addDocument(tenancyId: string, dto: AddDocumentDto, userId: string) {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: { room: { select: { propertyId: true } } },
    });

    if (!tenancy) {
      throw new NotFoundException('Tenancy not found');
    }

    await this.verifyPropertyAccess(tenancy.room.propertyId, userId);

    const document = await this.prisma.tenancyDocument.create({
      data: {
        tenancyId,
        title: dto.title,
        fileUrl: dto.fileUrl,
        fileType: dto.fileType,
      },
    });

    return document;
  }

  /**
   * Remove document
   */
  async removeDocument(
    tenancyId: string,
    documentId: string,
    userId: string,
  ) {
    const document = await this.prisma.tenancyDocument.findUnique({
      where: { id: documentId },
      include: { tenancy: { include: { room: { select: { propertyId: true } } } } },
    });

    if (!document || document.tenancyId !== tenancyId) {
      throw new NotFoundException('Document not found');
    }

    await this.verifyPropertyAccess(document.tenancy.room.propertyId, userId);

    await this.prisma.tenancyDocument.delete({
      where: { id: documentId },
    });

    return { message: 'Document removed successfully' };
  }

  /**
   * Terminate tenancy
   */
  async terminate(tenancyId: string, userId: string) {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: { room: { select: { propertyId: true } } },
    });

    if (!tenancy) {
      throw new NotFoundException('Tenancy not found');
    }

    await this.verifyPropertyAccess(tenancy.room.propertyId, userId);

    if (tenancy.status === TenancyStatus.TERMINATED) {
      throw new BadRequestException('Tenancy is already terminated');
    }

    const updated = await this.prisma.tenancy.update({
      where: { id: tenancyId },
      data: {
        status: TenancyStatus.TERMINATED,
        terminatedAt: new Date(),
      },
    });

    return this.enrichTenancy(updated);
  }

  /**
   * Renew tenancy (extend end date)
   */
  async renew(
    tenancyId: string,
    newEndDate: string,
    additionalDue: number,
    userId: string,
  ) {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: { room: { select: { propertyId: true } } },
    });

    if (!tenancy) {
      throw new NotFoundException('Tenancy not found');
    }

    await this.verifyPropertyAccess(tenancy.room.propertyId, userId);

    const endDate = new Date(newEndDate);
    if (endDate <= tenancy.endDate) {
      throw new BadRequestException('New end date must be after current end date');
    }

    const updated = await this.prisma.tenancy.update({
      where: { id: tenancyId },
      data: {
        endDate,
        totalDue: Number(tenancy.totalDue) + additionalDue,
        status: TenancyStatus.ACTIVE,
      },
      include: {
        room: { select: { roomNumber: true } },
        tenant: { select: { id: true, fullName: true, email: true } },
      },
    });

    return this.enrichTenancy(updated);
  }

  /**
   * Get tenancies for current user (tenant view)
   */
  async getMyTenancies(userId: string) {
    const tenancies = await this.prisma.tenancy.findMany({
      where: { tenantId: userId },
      orderBy: { startDate: 'desc' },
      include: {
        room: {
          select: {
            id: true,
            roomNumber: true,
            property: {
              select: {
                id: true,
                name: true,
                address: true,
                organization: { select: { currency: true } },
              },
            },
          },
        },
        documents: true,
      },
    });

    return tenancies.map((t) => this.enrichTenancy(t));
  }

  /**
   * Enrich tenancy with computed fields
   */
  private enrichTenancy(tenancy: any) {
    const balance = Number(tenancy.totalDue) - Number(tenancy.totalPaid);

    let daysRemaining: number | null = null;
    let statusLabel = tenancy.status;

    if (tenancy.endDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const endDate = new Date(tenancy.endDate);
      endDate.setHours(0, 0, 0, 0);

      daysRemaining = Math.ceil(
        (endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
      );

      // Update status label based on days
      if (tenancy.status === TenancyStatus.ACTIVE) {
        if (daysRemaining <= 0) {
          statusLabel = 'EXPIRED';
        } else if (daysRemaining <= 30) {
          statusLabel = 'EXPIRING_SOON';
        }
      }
    }

    return {
      ...tenancy,
      balance,
      daysRemaining,
      statusLabel,
    };
  }

  /**
   * Verify access to tenancy
   */
  private async verifyTenancyAccess(tenancy: any, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) return;

    // Tenant can view their own tenancy
    if (tenancy.tenantId === userId) return;

    // Otherwise check property access
    await this.verifyPropertyAccess(tenancy.room.propertyId, userId);
  }

  /**
   * Verify property access
   */
  private async verifyPropertyAccess(propertyId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) return;

    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundException('Property not found');
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: property.organizationId,
          userId,
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException('Access denied');
    }

    if (membership.role === Role.PROPERTY_MANAGER) {
      const assignment = await this.prisma.propertyManager.findFirst({
        where: { propertyId, userId },
      });

      if (!assignment) {
        throw new ForbiddenException('You are not assigned to this property');
      }
    }
  }
}
```

### Step 4: Create tenancies controller

Create file: `backend/src/tenancies/tenancies.controller.ts`

```typescript
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { TenanciesService } from './tenancies.service';
import {
  CreateTenancyDto,
  UpdateTenancyDto,
  RecordPaymentDto,
  AddDocumentDto,
} from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('tenancies')
export class TenanciesController {
  constructor(private tenanciesService: TenanciesService) {}

  @Post()
  async create(
    @Body() dto: CreateTenancyDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.tenanciesService.create(dto, userId);
  }

  @Get('my')
  async getMyTenancies(@CurrentUser('id') userId: string) {
    return this.tenanciesService.getMyTenancies(userId);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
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
  async terminate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.tenanciesService.terminate(id, userId);
  }

  @Post(':id/renew')
  async renew(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { newEndDate: string; additionalDue: number },
    @CurrentUser('id') userId: string,
  ) {
    return this.tenanciesService.renew(id, body.newEndDate, body.additionalDue, userId);
  }
}
```

### Step 5: Create tenancies module

Create file: `backend/src/tenancies/tenancies.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { TenanciesController } from './tenancies.controller';
import { TenanciesService } from './tenancies.service';

@Module({
  controllers: [TenanciesController],
  providers: [TenanciesService],
  exports: [TenanciesService],
})
export class TenanciesModule {}
```

Create file: `backend/src/tenancies/index.ts`

```typescript
export * from './tenancies.module';
export * from './tenancies.service';
```

### Step 6: Update app.module.ts

Add TenanciesModule to imports.

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/tenancies` | Owner/Manager | Create tenancy |
| GET | `/api/tenancies/my` | Tenant | Get my tenancies |
| GET | `/api/tenancies/:id` | Member/Tenant | Get tenancy |
| PUT | `/api/tenancies/:id` | Owner/Manager | Update tenancy |
| POST | `/api/tenancies/:id/payments` | Owner/Manager | Record payment |
| POST | `/api/tenancies/:id/documents` | Owner/Manager | Add document |
| DELETE | `/api/tenancies/:id/documents/:docId` | Owner/Manager | Remove document |
| POST | `/api/tenancies/:id/terminate` | Owner/Manager | Terminate |
| POST | `/api/tenancies/:id/renew` | Owner/Manager | Renew |

---

## Acceptance Criteria

- [ ] Tenancy created with room assignment
- [ ] No duplicate active tenancies per room
- [ ] Payment recording updates totalPaid
- [ ] Balance computed correctly
- [ ] Documents can be added/removed
- [ ] Tenant can view own tenancies
- [ ] Terminate and renew work correctly

---

## Next Work Unit

Proceed to **WU-012: Tenant Invitation Flow**
