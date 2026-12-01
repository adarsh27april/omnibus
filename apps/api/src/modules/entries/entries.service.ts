import { BadRequestException, Injectable } from "@nestjs/common";
import type { Entry, EntryListQuery, EntryCreate, EntryUpdate } from "@omnibus/shared";
import { EntriesRepository } from "./entries.repository";

@Injectable()
export class EntriesService {
  constructor(private readonly repository: EntriesRepository) {}

  async findByUserAndWork(userId: string, workId: string): Promise<Entry | null> {
    return this.repository.findById(userId, workId);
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
   * Accepts either an existing `workId` or a search-result `work` candidate.
   * Candidates are upserted by `(source, externalId)` before the entry is written,
   * so a user can add something they just found without a separate create-work call.
   */
  async createForUser(
    userId: string,
    input: EntryCreate,
  ): Promise<{ entry: Entry; created: boolean }> {
    let workId = input.workId;
    if (!workId && input.work) {
      workId = await this.repository.upsertWork(input.work);
    }
    if (!workId) {
      throw new BadRequestException({
        code: "validation_error",
        message: "Provide exactly one of workId or work.",
      });
    }
    return this.repository.create(userId, workId, input);
  }

  async update(userId: string, entryId: string, patch: EntryUpdate): Promise<Entry | null> {
    return this.repository.update(userId, entryId, patch);
  }

  async delete(userId: string, entryId: string): Promise<boolean> {
    return this.repository.delete(userId, entryId);
  }
}
