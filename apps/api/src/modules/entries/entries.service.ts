import { Injectable } from "@nestjs/common";
import type { Entry, EntryListQuery, EntryCreate, EntryUpdate } from "@omnibus/shared";
import { DbService } from "../db/db.service";
import { EntriesRepository } from "./entries.repository";

@Injectable()
export class EntriesService {
  constructor(private readonly repository: EntriesRepository) {}

  async findByUserAndWork(userId: string, workId: string): Promise<Entry | null> {
    return this.repository.findById(userId, workId);
  }

  async list(userId: string, query?: EntryListQuery): Promise<{ items: Entry[]; nextCursor: string | null }> {
    const safeQuery = {
      sort: query?.sort ?? "updated_desc",
      limit: query?.limit ?? 20,
      ...query,
    } as EntryListQuery;
    return this.repository.list(userId, safeQuery);
  }

  async create(userId: string, workId: string, input: EntryCreate): Promise<{ entry: Entry; created: boolean }> {
    return this.repository.create(userId, workId, input);
  }

  async update(userId: string, entryId: string, patch: EntryUpdate): Promise<Entry | null> {
    return this.repository.update(userId, entryId, patch);
  }

  async delete(userId: string, entryId: string): Promise<boolean> {
    return this.repository.delete(userId, entryId);
  }
}