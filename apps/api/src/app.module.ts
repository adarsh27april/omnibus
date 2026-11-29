import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthModule } from "./modules/auth/auth.module";
import { OriginGuard } from "./modules/auth/origin.guard";
import { CacheModule } from "./modules/cache/cache.module";
import { ConfigModule } from "./config/config.module";
import { DbModule } from "./modules/db/db.module";
import { HealthModule } from "./modules/health/health.module";
import { SearchModule } from "./modules/search/search.module";
import { WorksModule } from "./modules/works/works.module";
import { EntriesModule } from "./modules/entries/entries.module";
import { ImportsModule } from "./modules/imports/imports.module";

@Module({
  imports: [
    ConfigModule,
    DbModule,
    CacheModule,
    AuthModule,
    HealthModule,
    SearchModule,
    WorksModule,
    EntriesModule,
    ImportsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: OriginGuard }],
})
export class AppModule {}
