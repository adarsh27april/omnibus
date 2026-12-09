import { Injectable } from "@nestjs/common";
import type { Title } from "../../shared";
import { TitlesRepository } from "./titles.repository";

@Injectable()
export class TitlesService {
  constructor(private readonly titles: TitlesRepository) {}

  findById(titleId: string): Promise<Title | null> {
    return this.titles.findById(titleId);
  }
}
