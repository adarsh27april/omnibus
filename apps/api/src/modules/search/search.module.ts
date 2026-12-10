import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { TitlesModule } from "../titles/titles.module";
import { adaptersProvider } from "./adapters.provider";
import { CatalogRepository } from "./catalog.repository";
import { LiveSearchPolicy } from "./live-search.policy";
import { SearchController } from "./search.controller";
import { SearchService } from "./search.service";

@Module({
  imports: [AuthModule, TitlesModule],
  controllers: [SearchController],
  providers: [adaptersProvider, CatalogRepository, LiveSearchPolicy, SearchService],
})
export class SearchModule {}