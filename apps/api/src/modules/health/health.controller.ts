import { Controller, Get, Res } from "@nestjs/common";
import type { Health } from "@omnibus/shared";
import type { ReplyLike } from "../../common/http.types";
import { HealthService } from "./health.service";

@Controller("health")
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  async check(@Res({ passthrough: true }) reply: ReplyLike): Promise<Health> {
    const health = await this.healthService.check();
    if (health.status === "down") {
      reply.status(503);
    } else if (health.status === "degraded") {
      reply.status(200);
    }
    return health;
  }
}
