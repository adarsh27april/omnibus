import { Controller, Get, Param, Post, Body, Patch, Delete, HttpCode, HttpStatus, UseGuards, Req } from "@nestjs/common";
import type { User } from "@omnibus/shared";
import { EntriesService } from "./entries.service";
import { EntryCreate, EntryUpdate, EntryListQuery } from "@omnibus/shared";

@Controller("entries")
export class EntriesController {
  constructor(private readonly service: EntriesService) {}

  @Get()
  async list(@Req() request: { user: User; sessionId?: string }, @Body() query?: EntryListQuery) {
    return this.service.list(request.user.id, query);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Req() request: { user: User; sessionId?: string },
    @Body() body: EntryCreate,
  ) {
    return this.service.create(request.user.id, body.workId ?? body.work?.id ?? "", {
      status: body.status,
      progress: body.progress,
      rating: body.rating,
      notes: body.notes,
      isFavorite: body.isFavorite,
      startedAt: body.startedAt,
      finishedAt: body.finishedAt,
    });
  }

  @Patch("{entryId}")
  async update(
    @Req() request: { user: User; sessionId?: string },
    @Param("entryId") entryId: string,
    @Body() body: EntryUpdate,
  ) {
    return this.service.update(request.user.id, entryId, {
      status: body.status,
      progress: body.progress,
      rating: body.rating,
      notes: body.notes,
      isFavorite: body.isFavorite,
      startedAt: body.startedAt,
      finishedAt: body.finishedAt,
    });
  }

  @Delete("{entryId}")
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @Req() request: { user: User; sessionId?: string },
    @Param("entryId") entryId: string,
  ) {
    await this.service.delete(request.user.id, entryId);
  }
}