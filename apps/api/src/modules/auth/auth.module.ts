import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller";
import { AuthRepository } from "./auth.repository";
import { AuthService } from "./auth.service";
import { EmailService } from "./email.service";
import { RateLimitService } from "./rate-limit.service";
import { SessionGuard } from "./session.guard";

@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthRepository, EmailService, RateLimitService, SessionGuard],
  exports: [AuthService, SessionGuard, RateLimitService],
})
export class AuthModule {}
