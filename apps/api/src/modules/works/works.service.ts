import { Injectable } from "@nestjs/common";
import type { Work } from "@omnibus/shared";
import { WorksRepository } from "./works.repository";

@Injectable()
export class WorksService {
  constructor(private readonly works: WorksRepository) {}

  findById(workId: string): Promise<Work | null> {
    return this.works.findById(workId);
  }
}
