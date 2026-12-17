import { SettlementModule } from "./settlement/settlement.module";
import { PrivacyModule } from "./privacy/privacy.module";
import { UploadsModule } from "./uploads/uploads.module";
import { Controller, Get, Inject, Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule, ThrottlerGuard } from "@nestjs/throttler";
import { sql } from "drizzle-orm";
import { Database } from "./database/database";
import { AuthGuard, Public } from "./auth/auth.guard";
import { SessionService } from "./auth/session.service";
import { SessionController } from "./auth/session.controller";
import { PolicyService } from "./authorization/policy.service";
import { Global } from "@nestjs/common";
import { SellerModule } from "./seller/seller.module";
import { GrowthModule } from "./growth/growth.module";
import { FinanceModule } from "./finance/finance.module";
import { AfterModule } from "./after/after.module";
import { OrdersModule } from "./orders/orders.module";

@Controller()
class HealthController {
  constructor(@Inject(Database) private readonly database: Database) {}
  @Public()
  @Get("health")
  async health(): Promise<{ status: string }> {
    await this.database.db.execute(sql`select 1 from memberships limit 0`);
    return { status: "ok" };
  }
}

@Global()
@Module({
  providers: [Database, PolicyService],
  exports: [Database, PolicyService],
})
class DatabaseModule {}
@Module({
  imports: [DatabaseModule],
  providers: [
    SessionService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  controllers: [SessionController],
})
class AuthModule {}
@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
    DatabaseModule,
    AuthModule,
    SellerModule,
    GrowthModule,
    FinanceModule,
    AfterModule,
    OrdersModule,
    PrivacyModule,
    UploadsModule,
    SettlementModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
