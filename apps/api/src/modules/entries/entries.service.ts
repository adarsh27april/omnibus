import { BadRequestException, Injectable } from "@nestjs/common";
import type { Entry, EntryListQuery, EntryCreate, EntryUpdate } from "../../shared";
import { EntriesRepository } from "./entries.repository";

@Injectable()
export class EntriesService {
  constructor(private readonly repository: EntriesRepository) {}

  async findByUserAndTitle(userId: string, titleId: string): Promise<Entry | null> {
    return this.repository.findById(userId, titleId);
  }

  async get(userId: string, entryId: string): Promise<Entry | null> {
    return this.repository.findById(userId, entryId);
  }

  async list(
    userId: string,
    query?: EntryListQuery,
  ): Promise<{ items: Entry[]; nextCursor: string | null }> {
    return this.repository.list(userId, query ?? { sort: "updated_desc", limit: 20 });
  }

  /**
   * Accepts either an existing `titleId` or a search-result `title` candidate.
   * Candidates are upserted by `(source, externalId)` before the entry is written,
   * so a user can add something they just found without a separate create-title call.
   */
  async createForUser(
    userId: string,
    input: EntryCreate,
  ): Promise<{ entry: Entry; created: boolean }> {
    let titleId = input.titleId;
    if (!titleId && input.title) {
      titleId = await this.repository.upsertTitle(input.title);
    }
    if (!titleId) {
      throw new BadRequestException({
        code: "validation_error",
        message: "Provide exactly one of titleId or title.",
      });
    }
    return this.repository.create(userId, titleId, input);
  }

  async update(userId: string, entryId: string, patch: EntryUpdate): Promise<Entry | null> {
    return this.repository.update(userId, entryId, patch);
  }

  async delete(userId: string, entryId: string): Promise<boolean> {
    return this.repository.delete(userId, entryId);
  }
}
