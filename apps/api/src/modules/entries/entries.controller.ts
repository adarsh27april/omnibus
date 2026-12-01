import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { createZodDto } from "nestjs-zod";
import {
  entryCreateSchema,
  entryListQuerySchema,
  entryUpdateSchema,
  type Entry,
  type EntryList,
  type User,
} from "@omnibus/shared";
import type { ReplyLike } from "../../common/http.types";
import { SessionGuard } from "../auth/session.guard";
import { EntriesService } from "./entries.service";

export class EntryCreateDto extends createZodDto(entryCreateSchema) {}
export class EntryUpdateDto extends createZodDto(entryUpdateSchema) {}
export class EntryListQueryDto extends createZodDto(entryListQuerySchema) {}

type AuthedRequest = { user: User; sessionId?: string };

@Controller("entries")
@UseGuards(SessionGuard)
export class EntriesController {
  constructor(private readonly service: EntriesService) {}

  @Get()
  list(
    @Req() request: AuthedRequest,
    @Query() query: EntryListQueryDto,
  ): Promise<EntryList> {
    return this.service.list(request.user.id, query);
  }

  @Post()
  async create(
    @Req() request: AuthedRequest,
    @Body() body: EntryCreateDto,
    @Res({ passthrough: true }) reply: ReplyLike,
  ): Promise<Entry> {
    const { entry, created } = await this.service.createForUser(request.user.id, body);
    reply.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return entry;
  }

  @Get(":entryId")
  async get(
    @Req() request: AuthedRequest,
    @Param("entryId", ParseIntPipe) entryId: number,
  ): Promise<Entry> {
    const entry = await this.service.get(request.user.id, String(entryId));
    if (!entry) throw new NotFoundException({ code: "not_found", message: "Entry not found." });
    return entry;
  }

  @Patch(":entryId")
  async update(
    @Req() request: AuthedRequest,
    @Param("entryId", ParseIntPipe) entryId: number,
    @Body() body: EntryUpdateDto,
  ): Promise<Entry> {
    const entry = await this.service.update(request.user.id, String(entryId), body);
    if (!entry) throw new NotFoundException({ code: "not_found", message: "Entry not found." });
    return entry;
  }

  @Delete(":entryId")
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @Req() request: AuthedRequest,
    @Param("entryId", ParseIntPipe) entryId: number,
  ): Promise<void> {
    const deleted = await this.service.delete(request.user.id, String(entryId));
    if (!deleted) throw new NotFoundException({ code: "not_found", message: "Entry not found." });
  }
}
