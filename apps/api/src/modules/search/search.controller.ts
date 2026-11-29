import { Controller, Get, Query } from "@nestjs/common";
import { createZodDto } from "nestjs-zod";
import { searchQuerySchema, type SearchResponse } from "@omnibus/shared";
import { SearchService } from "./search.service";

export class SearchQueryDto extends createZodDto(searchQuerySchema) {}

@Controller("search")
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  search(@Query() query: SearchQueryDto): Promise<SearchResponse> {
    return this.searchService.search(query);
  }
}
