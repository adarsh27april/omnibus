import { Controller, Get, NotFoundException, Param } from "@nestjs/common";
import type { Work } from "@omnibus/shared";
import { WorksService } from "./works.service";

@Controller("works")
export class WorksController {
  constructor(private readonly worksService: WorksService) {}

  @Get(":workId")
  async get(@Param("workId") workId: string): Promise<Work> {
    // IDs are bigints serialised as strings; anything else cannot exist.
    if (!/^\d+$/.test(workId)) {
      throw new NotFoundException("Work not found");
    }

    const work = await this.worksService.findById(workId);
    if (!work) {
      throw new NotFoundException("Work not found");
    }
    return work;
  }
}
