import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { ImportsController } from "./imports.controller";
import { ImportsService } from "./imports.service";
import { ImportsRepository } from "./imports.repository";

@Module({
  imports: [AuthModule],
  controllers: [ImportsController],
  providers: [ImportsService, ImportsRepository],
  exports: [ImportsService, ImportsRepository],
})
export class ImportsModule {}
