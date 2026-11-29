import type { NestFastifyApplication } from "@nestjs/platform-fastify";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import { ZodValidationPipe } from "nestjs-zod";
import { ProblemDetailsFilter } from "./common/filters/problem-details.filter";

/**
 * App configuration shared by main.ts and the e2e tests, so the tested
 * surface matches the served surface.
 */
export async function configureApp(app: NestFastifyApplication): Promise<void> {
  await app.register(cookie);
  await app.register(helmet);

  app.setGlobalPrefix("api");
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(new ProblemDetailsFilter());
}
