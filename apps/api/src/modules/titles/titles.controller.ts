import { Controller, Get, NotFoundException, Param } from "@nestjs/common";
import type { Title } from "../../shared";
import { TitlesService } from "./titles.service";

@Controller("titles")
export class TitlesController {
  constructor(private readonly titlesService: TitlesService) {}

  @Get(":titleId")
  async get(@Param("titleId") titleId: string): Promise<Title> {
    // IDs are bigints serialised as strings; anything else cannot exist.
    if (!/^\d+$/.test(titleId)) {
      throw new NotFoundException("Title not found");
    }

    const title = await this.titlesService.findById(titleId);
    if (!title) {
      throw new NotFoundException("Title not found");
    }
    return title;
  }
}
