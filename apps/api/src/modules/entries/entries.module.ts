import { Module } from "@nestjs/common";
import { EntriesController } from "./entries.controller";
import { EntriesService } from "./entries.service";
import { EntriesRepository } from "./entries.repository";

@Module({
  controllers: [EntriesController],
  providers: [EntriesService, EntriesRepository],
  exports: [EntriesService, EntriesRepository],
})
export class EntriesModule {}