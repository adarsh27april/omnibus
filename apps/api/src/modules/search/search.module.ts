import { Module } from "@nestjs/common";
import { WorksModule } from "../works/works.module";
import { adaptersProvider } from "./adapters.provider";
import { SearchController } from "./search.controller";
import { SearchService } from "./search.service";

@Module({
  imports: [WorksModule],
  controllers: [SearchController],
  providers: [adaptersProvider, SearchService],
})
export class SearchModule {}
