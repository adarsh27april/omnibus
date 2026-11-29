import "reflect-metadata";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { AppModule } from "./app.module";
import { configureApp } from "./app.config";

async function bootstrap(): Promise<void> {
  loadDotenv({
    path: [resolve(process.cwd(), "../../.env"), resolve(process.cwd(), ".env")],
  });

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ trustProxy: true }),
  );

  await configureApp(app);
  app.enableShutdownHooks();

  const port = Number(process.env.PORT ?? 3001);
  await app.listen({ port, host: "0.0.0.0" });
  console.log(`Omnibus api listening on http://localhost:${port}/api`);
}

bootstrap().catch((error: unknown) => {
  console.error("failed to start api", error);
  process.exit(1);
});
