import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { AuthModule } from "./modules/auth/auth.module";
import { OriginGuard } from "./modules/auth/origin.guard";
import { ConfigModule } from "./config/config.module";
import { DbModule } from "./modules/db/db.module";
import { HealthModule } from "./modules/health/health.module";
import { SearchModule } from "./modules/search/search.module";
import { TitlesModule } from "./modules/titles/titles.module";
import { EntriesModule } from "./modules/entries/entries.module";
import { ImportsModule } from "./modules/imports/imports.module";

@Module({
  imports: [
    ConfigModule,
    DbModule,
    AuthModule,
    HealthModule,
    SearchModule,
    TitlesModule,
    EntriesModule,
    ImportsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: OriginGuard }],
})
export class AppModule {}
