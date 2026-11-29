import { Controller, Post, Body, Get, Param, HttpCode, HttpStatus } from "@nestjs/common";
import type { Import } from "@omnibus/shared";
import { ImportsService } from "./imports.service";
import { ImportCreate } from "@omnibus/shared";

@Controller("imports")
export class ImportsController {
  constructor(private readonly service: ImportsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() body: ImportCreate) {
    return this.service.createImport(body.source, body.username, "");
  }

  @Get()
  async list() {
    // TODO: add user context filtering
    return this.service.list("" as string);
  }

  @Get("{id}")
  async get(@Param("id") id: string) {
    return this.service.getImport(id, "" as string);
  }
}