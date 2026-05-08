# WU-001: Project Restructure & NestJS Setup

## Objective
Create the new `backend/` folder with NestJS project structure. The existing `server/` folder remains untouched (legacy reference).

## Prerequisites
- None (this is the first work unit)
- Node.js 20+ installed
- On branch `tenancy-360`

## Context
We're building a new NestJS backend alongside the existing Express server. The new backend will live in `backend/` and eventually replace `server/`.

---

## Step-by-Step Instructions

### Step 1: Create backend folder and initialize NestJS

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija
mkdir backend
cd backend
npm init -y
```

### Step 2: Install NestJS dependencies

```bash
npm install @nestjs/common @nestjs/core @nestjs/platform-express reflect-metadata rxjs
npm install @nestjs/config @nestjs/jwt @nestjs/passport passport passport-jwt passport-local
npm install @prisma/client bcrypt class-validator class-transformer
npm install --save-dev @nestjs/cli @nestjs/schematics @nestjs/testing
npm install --save-dev typescript @types/node @types/bcrypt @types/passport-jwt @types/passport-local
npm install --save-dev prisma ts-node tsconfig-paths jest @types/jest ts-jest
npm install --save-dev eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin prettier
```

### Step 3: Create tsconfig.json

Create file: `backend/tsconfig.json`

```json
{
  "compilerOptions": {
    "module": "commonjs",
    "declaration": true,
    "removeComments": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "allowSyntheticDefaultImports": true,
    "target": "ES2021",
    "sourceMap": true,
    "outDir": "./dist",
    "baseUrl": "./",
    "incremental": true,
    "skipLibCheck": true,
    "strictNullChecks": true,
    "noImplicitAny": true,
    "strictBindCallApply": true,
    "forceConsistentCasingInFileNames": true,
    "noFallthroughCasesInSwitch": true,
    "paths": {
      "@/*": ["src/*"]
    }
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

### Step 4: Create nest-cli.json

Create file: `backend/nest-cli.json`

```json
{
  "$schema": "https://json.schemastore.org/nest-cli",
  "collection": "@nestjs/schematics",
  "sourceRoot": "src",
  "compilerOptions": {
    "deleteOutDir": true
  }
}
```

### Step 5: Update package.json scripts

Update `backend/package.json` to include:

```json
{
  "name": "tenancy360-backend",
  "version": "1.0.0",
  "description": "Tenancy 360 Backend API",
  "scripts": {
    "build": "nest build",
    "start": "nest start",
    "start:dev": "nest start --watch",
    "start:debug": "nest start --debug --watch",
    "start:prod": "node dist/main",
    "lint": "eslint \"{src,apps,libs,test}/**/*.ts\" --fix",
    "test": "jest",
    "test:watch": "jest --watch",
    "test:cov": "jest --coverage",
    "prisma:generate": "prisma generate",
    "prisma:migrate": "prisma migrate dev",
    "prisma:studio": "prisma studio"
  },
  "dependencies": {
    "@nestjs/common": "^10.0.0",
    "@nestjs/config": "^3.0.0",
    "@nestjs/core": "^10.0.0",
    "@nestjs/jwt": "^10.0.0",
    "@nestjs/passport": "^10.0.0",
    "@nestjs/platform-express": "^10.0.0",
    "@prisma/client": "^5.0.0",
    "bcrypt": "^5.1.1",
    "class-transformer": "^0.5.1",
    "class-validator": "^0.14.0",
    "passport": "^0.7.0",
    "passport-jwt": "^4.0.1",
    "passport-local": "^1.0.0",
    "reflect-metadata": "^0.2.0",
    "rxjs": "^7.8.1"
  },
  "devDependencies": {
    "@nestjs/cli": "^10.0.0",
    "@nestjs/schematics": "^10.0.0",
    "@nestjs/testing": "^10.0.0",
    "@types/bcrypt": "^5.0.2",
    "@types/jest": "^29.5.0",
    "@types/node": "^20.0.0",
    "@types/passport-jwt": "^4.0.1",
    "@types/passport-local": "^1.0.38",
    "@typescript-eslint/eslint-plugin": "^6.0.0",
    "@typescript-eslint/parser": "^6.0.0",
    "eslint": "^8.0.0",
    "jest": "^29.5.0",
    "prettier": "^3.0.0",
    "prisma": "^5.0.0",
    "ts-jest": "^29.1.0",
    "ts-node": "^10.9.0",
    "tsconfig-paths": "^4.2.0",
    "typescript": "^5.0.0"
  }
}
```

### Step 6: Create folder structure

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/{auth,users,organizations,properties,rooms,tenancies,tickets,bids,notifications,common/{decorators,guards,filters,pipes,interfaces}}
mkdir -p prisma
```

### Step 7: Create main.ts

Create file: `backend/src/main.ts`

```typescript
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // CORS
  app.enableCors({
    origin: configService.get('CORS_ORIGIN', 'http://localhost:5173'),
    credentials: true,
  });

  // API prefix
  app.setGlobalPrefix('api');

  const port = configService.get('PORT', 3000);
  await app.listen(port);
  console.log(`Tenancy 360 API running on http://localhost:${port}/api`);
}

bootstrap();
```

### Step 8: Create app.module.ts

Create file: `backend/src/app.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
  ],
  controllers: [AppController],
  providers: [],
})
export class AppModule {}
```

### Step 9: Create app.controller.ts (health check)

Create file: `backend/src/app.controller.ts`

```typescript
import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get('health')
  health() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      service: 'tenancy360-api',
    };
  }
}
```

### Step 10: Create .env.example

Create file: `backend/.env.example`

```env
# Database
DATABASE_URL="postgresql://tenancy360:tenancy360@localhost:5432/tenancy360"

# JWT
JWT_SECRET="change-this-to-a-secure-random-string"
JWT_REFRESH_SECRET="change-this-to-another-secure-random-string"
JWT_EXPIRY="15m"
JWT_REFRESH_EXPIRY="7d"

# Google OAuth (optional initially)
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GOOGLE_CALLBACK_URL="http://localhost:3000/api/auth/google/callback"

# Email (optional initially)
RESEND_API_KEY=""

# Redis (optional initially)
REDIS_URL="redis://localhost:6379"

# App
PORT=3000
NODE_ENV="development"
CORS_ORIGIN="http://localhost:5173"
```

### Step 11: Create .env.local (copy from example)

Create file: `backend/.env.local`

Copy contents from `.env.example` and fill in real values (especially DATABASE_URL from existing `.env` in root).

### Step 12: Create jest.config.js

Create file: `backend/jest.config.js`

```javascript
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': 'ts-jest',
  },
  collectCoverageFrom: ['**/*.(t|j)s'],
  coverageDirectory: '../coverage',
  testEnvironment: 'node',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
};
```

### Step 13: Create .gitignore additions

Add to root `.gitignore` (or create `backend/.gitignore`):

```
# Backend specific
backend/node_modules/
backend/dist/
backend/.env.local
backend/coverage/
```

### Step 14: Verify installation

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
npm install
npm run build
npm run start:dev
```

Server should start and respond to `http://localhost:3000/api/health`

---

## Files Created

| Path | Purpose |
|------|---------|
| `backend/package.json` | Dependencies and scripts |
| `backend/tsconfig.json` | TypeScript configuration |
| `backend/nest-cli.json` | NestJS CLI configuration |
| `backend/jest.config.js` | Test configuration |
| `backend/.env.example` | Environment template |
| `backend/.env.local` | Local environment (not committed) |
| `backend/src/main.ts` | Application entry point |
| `backend/src/app.module.ts` | Root module |
| `backend/src/app.controller.ts` | Health check endpoint |

---

## Acceptance Criteria

- [ ] `backend/` folder exists with NestJS project
- [ ] `npm install` completes without errors
- [ ] `npm run build` compiles successfully
- [ ] `npm run start:dev` starts server
- [ ] `GET http://localhost:3000/api/health` returns `{ status: 'ok', ... }`
- [ ] TypeScript compiles without errors

---

## Common Pitfalls

1. **Wrong Node version** - Must be Node 20+. Check with `node --version`
2. **Missing reflect-metadata** - Must import at top of main.ts (NestJS does this)
3. **Port conflict** - Existing Express server may be on 3000. Stop it first or use PORT=3001
4. **Missing .env.local** - Copy from .env.example and add real DATABASE_URL

---

## Next Work Unit

After completing this unit, proceed to **WU-002: Prisma Schema - Core Tables**
