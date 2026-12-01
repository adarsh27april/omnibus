import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { EntriesController } from "./entries.controller";
import { EntriesService } from "./entries.service";
import { EntriesRepository } from "./entries.repository";

@Module({
  imports: [AuthModule],
  controllers: [EntriesController],
  providers: [EntriesService, EntriesRepository],
  exports: [EntriesService, EntriesRepository],
})
export class EntriesModule {}
