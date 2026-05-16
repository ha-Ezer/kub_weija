import { Module } from '@nestjs/common';
import { UnlocksController } from './unlocks.controller';
import { UnlocksService } from './unlocks.service';
import { TokensModule } from '../tokens/tokens.module';

@Module({
  imports: [TokensModule],
  controllers: [UnlocksController],
  providers: [UnlocksService],
  exports: [UnlocksService],
})
export class UnlocksModule {}
