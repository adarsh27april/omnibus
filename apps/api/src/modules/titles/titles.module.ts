import { Module } from "@nestjs/common";
import { TitlesController } from "./titles.controller";
import { TitlesRepository } from "./titles.repository";
import { TitlesService } from "./titles.service";

@Module({
  controllers: [TitlesController],
  providers: [TitlesService, TitlesRepository],
  exports: [TitlesRepository],
})
export class TitlesModule {}
