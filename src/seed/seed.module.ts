import { Module } from '@nestjs/common';
import { SeedService } from './seed.service';
import { DbModule } from 'src/db/db.module';

@Module({
  imports:[DbModule],
  providers: [SeedService]
})
export class SeedModule {}
