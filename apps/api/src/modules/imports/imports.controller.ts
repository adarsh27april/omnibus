import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { createZodDto } from "nestjs-zod";
import {
  importCreateSchema,
  type Import,
  type ImportDetail,
  type User,
} from "@omnibus/shared";
import { SessionGuard } from "../auth/session.guard";
import { ImportsService } from "./imports.service";

export class ImportCreateDto extends createZodDto(importCreateSchema) {}

type AuthedRequest = { user: User; sessionId?: string };

@Controller("imports")
@UseGuards(SessionGuard)
export class ImportsController {
  constructor(private readonly service: ImportsService) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  create(
    @Req() request: AuthedRequest,
    @Body() body: ImportCreateDto,
  ): Promise<Import> {
    return this.service.createImport(request.user.id, body);
  }

  @Get()
  list(@Req() request: AuthedRequest): Promise<Import[]> {
    return this.service.list(request.user.id);
  }

  @Get(":id")
  async get(
    @Req() request: AuthedRequest,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<ImportDetail> {
    const job = await this.service.getImport(request.user.id, id);
    if (!job) throw new NotFoundException({ code: "not_found", message: "Import not found." });
    return job;
  }
}
