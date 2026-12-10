import { Controller, Get, Query, Req } from "@nestjs/common";
import { createZodDto } from "nestjs-zod";
import type { RequestLike } from "../../common/http.types";
import { searchQuerySchema, type SearchResponse } from "../../shared";
import { LiveSearchPolicy } from "./live-search.policy";
import { SearchService } from "./search.service";

export class SearchQueryDto extends createZodDto(searchQuerySchema) {}

@Controller("search")
export class SearchController {
  constructor(
    private readonly searchService: SearchService,
    private readonly liveSearchPolicy: LiveSearchPolicy,
  ) {}

  @Get()
  async search(
    @Req() request: RequestLike,
    @Query() query: SearchQueryDto,
  ): Promise<SearchResponse> {
    await this.liveSearchPolicy.enforce(request, query);
    return this.searchService.search(query);
  }
}