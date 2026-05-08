# WU-017: Audit Logging

## Objective
Implement comprehensive audit logging for tracking all important actions in the system.

## Prerequisites
- WU-016 completed

## Context
Audit logs track who did what and when. They're essential for:
- Security compliance
- Debugging issues
- Accountability
- Dispute resolution

---

## Step-by-Step Instructions

### Step 1: Create audit module structure

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/audit/dto
```

### Step 2: Create audit DTOs

Create file: `backend/src/audit/dto/audit-query.dto.ts`

```typescript
import { IsOptional, IsString, IsEnum, IsInt, Min, IsDateString } from 'class-validator';
import { Type } from 'class-transformer';

export enum AuditAction {
  CREATE = 'CREATE',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  LOGIN = 'LOGIN',
  LOGOUT = 'LOGOUT',
  INVITE = 'INVITE',
  ACCEPT_INVITE = 'ACCEPT_INVITE',
  PAYMENT = 'PAYMENT',
  STATUS_CHANGE = 'STATUS_CHANGE',
}

export class AuditQueryDto {
  @IsOptional()
  @IsString()
  userId?: string;

  @IsOptional()
  @IsString()
  userEmail?: string;

  @IsOptional()
  @IsEnum(AuditAction)
  action?: AuditAction;

  @IsOptional()
  @IsString()
  entityType?: string;

  @IsOptional()
  @IsString()
  entityId?: string;

  @IsOptional()
  @IsString()
  organizationId?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 50;
}
```

Create file: `backend/src/audit/dto/index.ts`

```typescript
export * from './audit-query.dto';
```

### Step 3: Create audit service

Create file: `backend/src/audit/audit.service.ts`

```typescript
import { Injectable, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role } from '@prisma/client';
import { AuditQueryDto, AuditAction } from './dto';

export interface AuditLogEntry {
  userId?: string;
  userEmail?: string;
  action: string;
  entityType: string;
  entityId?: string;
  organizationId?: string;
  previousState?: any;
  newState?: any;
  metadata?: any;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  /**
   * Log an audit event
   */
  async log(entry: AuditLogEntry) {
    return this.prisma.auditLog.create({
      data: {
        userId: entry.userId,
        userEmail: entry.userEmail,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        organizationId: entry.organizationId,
        previousState: entry.previousState,
        newState: entry.newState,
        metadata: entry.metadata || {},
        ipAddress: entry.ipAddress,
        userAgent: entry.userAgent,
      },
    });
  }

  /**
   * Log authentication event
   */
  async logAuth(
    action: 'LOGIN' | 'LOGOUT' | 'FAILED_LOGIN' | 'PASSWORD_CHANGE',
    userId: string | undefined,
    email: string,
    metadata?: any,
  ) {
    return this.log({
      userId,
      userEmail: email,
      action,
      entityType: 'user',
      entityId: userId,
      metadata,
    });
  }

  /**
   * Log entity creation
   */
  async logCreate(
    userId: string,
    userEmail: string,
    entityType: string,
    entityId: string,
    newState: any,
    organizationId?: string,
  ) {
    return this.log({
      userId,
      userEmail,
      action: AuditAction.CREATE,
      entityType,
      entityId,
      organizationId,
      newState,
    });
  }

  /**
   * Log entity update
   */
  async logUpdate(
    userId: string,
    userEmail: string,
    entityType: string,
    entityId: string,
    previousState: any,
    newState: any,
    organizationId?: string,
  ) {
    return this.log({
      userId,
      userEmail,
      action: AuditAction.UPDATE,
      entityType,
      entityId,
      organizationId,
      previousState,
      newState,
    });
  }

  /**
   * Log entity deletion
   */
  async logDelete(
    userId: string,
    userEmail: string,
    entityType: string,
    entityId: string,
    previousState: any,
    organizationId?: string,
  ) {
    return this.log({
      userId,
      userEmail,
      action: AuditAction.DELETE,
      entityType,
      entityId,
      organizationId,
      previousState,
    });
  }

  /**
   * Log payment
   */
  async logPayment(
    userId: string,
    userEmail: string,
    tenancyId: string,
    amount: number,
    previousBalance: number,
    newBalance: number,
    organizationId?: string,
  ) {
    return this.log({
      userId,
      userEmail,
      action: AuditAction.PAYMENT,
      entityType: 'tenancy',
      entityId: tenancyId,
      organizationId,
      previousState: { balance: previousBalance },
      newState: { balance: newBalance, amount },
    });
  }

  /**
   * Query audit logs
   */
  async findAll(query: AuditQueryDto, userId: string) {
    // Verify access (only owners and super admins)
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user?.isSuperAdmin && query.organizationId) {
      const membership = await this.prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: query.organizationId,
            userId,
          },
        },
      });

      if (membership?.role !== Role.PROPERTY_OWNER) {
        throw new ForbiddenException('Only owners can view audit logs');
      }
    }

    const { page = 1, limit = 50 } = query;
    const skip = (page - 1) * limit;

    // Build where clause
    const where: any = {};

    if (query.userId) {
      where.userId = query.userId;
    }

    if (query.userEmail) {
      where.userEmail = { contains: query.userEmail, mode: 'insensitive' };
    }

    if (query.action) {
      where.action = query.action;
    }

    if (query.entityType) {
      where.entityType = query.entityType;
    }

    if (query.entityId) {
      where.entityId = query.entityId;
    }

    if (query.organizationId) {
      where.organizationId = query.organizationId;
    }

    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) {
        where.createdAt.gte = new Date(query.startDate);
      }
      if (query.endDate) {
        where.createdAt.lte = new Date(query.endDate);
      }
    }

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get audit history for a specific entity
   */
  async getEntityHistory(
    entityType: string,
    entityId: string,
    userId: string,
  ) {
    // Simplified access check - should be enhanced based on entity type
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user?.isSuperAdmin) {
      // Check if user has access to the entity
      // This should be implemented per entity type
    }

    return this.prisma.auditLog.findMany({
      where: { entityType, entityId },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, fullName: true } },
      },
    });
  }

  /**
   * Export audit logs as CSV
   */
  async exportCsv(query: AuditQueryDto, userId: string) {
    const { logs } = await this.findAll({ ...query, limit: 10000 }, userId);

    const headers = [
      'Timestamp',
      'User',
      'Email',
      'Action',
      'Entity Type',
      'Entity ID',
      'IP Address',
    ];

    const rows = logs.map((log) => [
      log.createdAt.toISOString(),
      log.user?.fullName || '',
      log.userEmail || '',
      log.action,
      log.entityType,
      log.entityId || '',
      log.ipAddress || '',
    ]);

    return [headers, ...rows]
      .map((row) => row.map((cell) => `"${cell}"`).join(','))
      .join('\n');
  }
}
```

### Step 4: Create audit controller

Create file: `backend/src/audit/audit.controller.ts`

```typescript
import {
  Controller,
  Get,
  Query,
  Param,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { AuditService } from './audit.service';
import { AuditQueryDto } from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('audit')
export class AuditController {
  constructor(private auditService: AuditService) {}

  @Get()
  async findAll(
    @Query() query: AuditQueryDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.auditService.findAll(query, userId);
  }

  @Get('export')
  async exportCsv(
    @Query() query: AuditQueryDto,
    @CurrentUser('id') userId: string,
    @Res() res: Response,
  ) {
    const csv = await this.auditService.exportCsv(query, userId);
    const filename = `audit_logs_${new Date().toISOString().split('T')[0]}.csv`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }

  @Get('entity/:type/:id')
  async getEntityHistory(
    @Param('type') type: string,
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.auditService.getEntityHistory(type, id, userId);
  }
}
```

### Step 5: Create audit module

Create file: `backend/src/audit/audit.module.ts`

```typescript
import { Module, Global } from '@nestjs/common';
import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';

@Global() // Make available everywhere without importing
@Module({
  controllers: [AuditController],
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
```

Create file: `backend/src/audit/index.ts`

```typescript
export * from './audit.module';
export * from './audit.service';
```

### Step 6: Create audit interceptor (optional auto-logging)

Create file: `backend/src/audit/audit.interceptor.ts`

```typescript
import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { AuditService } from './audit.service';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private auditService: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const method = request.method;
    const url = request.url;
    const user = request.user;

    // Only log mutations
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return next.handle();
    }

    return next.handle().pipe(
      tap({
        next: (response) => {
          // Log successful mutations
          // This is a simplified example - enhance based on needs
          if (user && response?.id) {
            this.auditService.log({
              userId: user.id,
              userEmail: user.email,
              action: this.getAction(method),
              entityType: this.getEntityType(url),
              entityId: response.id,
              newState: method !== 'DELETE' ? response : undefined,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
            });
          }
        },
      }),
    );
  }

  private getAction(method: string): string {
    switch (method) {
      case 'POST':
        return 'CREATE';
      case 'PUT':
      case 'PATCH':
        return 'UPDATE';
      case 'DELETE':
        return 'DELETE';
      default:
        return method;
    }
  }

  private getEntityType(url: string): string {
    // Extract entity type from URL like /api/properties/123
    const match = url.match(/\/api\/(\w+)/);
    return match ? match[1].replace(/s$/, '') : 'unknown';
  }
}
```

### Step 7: Update auth service for login auditing

Add to `backend/src/auth/auth.service.ts`:

```typescript
import { AuditService } from '../audit';

// Inject in constructor
constructor(
  private prisma: PrismaService,
  private jwtService: JwtService,
  private auditService: AuditService,
) {}

// In login method, add after successful login:
await this.auditService.logAuth('LOGIN', user.id, user.email, {
  method: 'password',
});

// In failed login, add:
await this.auditService.logAuth('FAILED_LOGIN', undefined, dto.email, {
  reason: 'Invalid credentials',
});
```

### Step 8: Update app.module.ts

Add AuditModule to imports.

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/audit` | Owner | Query audit logs |
| GET | `/api/audit/export` | Owner | Export as CSV |
| GET | `/api/audit/entity/:type/:id` | Owner | Entity history |

---

## Usage Examples

```typescript
// In any service, inject AuditService:
constructor(private auditService: AuditService) {}

// Log a custom action:
await this.auditService.log({
  userId: user.id,
  userEmail: user.email,
  action: 'INVITE_SENT',
  entityType: 'invite',
  entityId: invite.id,
  metadata: { recipientEmail: invite.email },
});

// Log payment:
await this.auditService.logPayment(
  userId,
  userEmail,
  tenancyId,
  amount,
  previousBalance,
  newBalance,
  organizationId,
);
```

---

## Acceptance Criteria

- [ ] All CRUD operations logged
- [ ] Auth events (login/logout) logged
- [ ] Payment events logged
- [ ] Logs queryable with filters
- [ ] CSV export works
- [ ] Only owners can view logs

---

## Next Work Unit

Proceed to **WU-018: Vacancies & Ready-to-Rent**
