import { Module } from "@nestjs/common";
import { TitlesModule } from "../titles/titles.module";
import { adaptersProvider } from "./adapters.provider";
import { SearchController } from "./search.controller";
import { SearchService } from "./search.service";

@Module({
  imports: [TitlesModule],
  controllers: [SearchController],
  providers: [adaptersProvider, SearchService],
})
export class SearchModule {}
