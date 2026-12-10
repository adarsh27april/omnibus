import { Module } from "@nestjs/common";
import { TitlesModule } from "../titles/titles.module";
import { adaptersProvider } from "./adapters.provider";
import { CatalogRepository } from "./catalog.repository";
import { SearchController } from "./search.controller";
import { SearchService } from "./search.service";

@Module({
  imports: [TitlesModule],
  controllers: [SearchController],
  providers: [adaptersProvider, CatalogRepository, SearchService],
})
export class SearchModule {}
