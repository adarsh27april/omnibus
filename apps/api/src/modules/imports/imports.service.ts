import { Injectable } from "@nestjs/common";
import type { Import, ImportCreate, ImportDetail } from "@omnibus/shared";
import { ImportsRepository } from "./imports.repository";

@Injectable()
export class ImportsService {
  constructor(private readonly repository: ImportsRepository) {}

  async createImport(userId: string, input: ImportCreate): Promise<Import> {
    return this.repository.create(userId, input.source);
  }

  async list(userId: string): Promise<Import[]> {
    return this.repository.list(userId);
  }

  async getImport(userId: string, importId: string): Promise<ImportDetail | null> {
    return this.repository.get(userId, importId);
  }
}
