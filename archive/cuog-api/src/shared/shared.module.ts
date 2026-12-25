import { SellerController } from "../seller/seller.controller";
import { SupportController } from "../seller/support.controller";
import { AfterController } from "../after/after.controller";
import { OrdersController } from "../orders/orders.controller";
import { GrowthController } from "../growth/growth.controller";
import { FinanceController } from "../finance/finance.controller";
import { DraftService } from "../seller/draft.service";
import { SharedDrafts } from "./seller";
import { DelegationService } from "../seller/delegation.service";
import { SharedGrants } from "./seller";
import { SupportService } from "../seller/support.service";
import { SharedSupport } from "./seller";
import { OrdersService } from "../orders/orders.service";
import { SharedOrders } from "./orders";
import { AfterService } from "../after/after.service";
import { SharedAfter } from "./after";
import { FinanceService } from "../finance/finance.service";
import { SharedFinance } from "./finance";
import { GrowthService } from "../growth/growth.service";
import { SharedGrowth } from "./growth";
import { AssistanceController } from "./assistance.controller";
import { AssistanceService } from "./assistance.service";
import { Live } from "../after/live";
import { LocalCarrier } from "../orders/carrier";
import { SharedDb, AuthRequest, operator, backend, one, sql } from "./base";
import {
  Module,
  Controller,
  Post,
  Inject,
  Req,
  Param,
  ParseUUIDPipe,
} from "@nestjs/common";
@Controller()
class Actions {
  constructor(
    @Inject(SharedFinance) private finance: SharedFinance,
    @Inject(SharedGrowth) private growth: SharedGrowth,
    @Inject(SharedDb) private db: SharedDb,
  ) {}
  @Post("local/finance/settlements/:id/approve")
  approve(@Req() c: AuthRequest, @Param("id", ParseUUIDPipe) id: string) {
    return this.finance.approve(c, id);
  }
  @Post("seller/promotions/:id/publish")
  publish(@Req() c: AuthRequest, @Param("id", ParseUUIDPipe) id: string) {
    return this.growth.switchOffer(c, id, true);
  }
  @Post("local/operations/orders/:id/complete")
  complete(@Req() c: AuthRequest, @Param("id", ParseUUIDPipe) id: string) {
    return this.db.run(c, async (tx) => {
      await operator(tx, c, "operations");
      await backend(tx);
      return one(
        tx,
        sql`select order_transition(${id},'completed',null) status`,
      );
    });
  }
}
@Module({
  controllers: [
    Actions,
    AssistanceController,
    SellerController,
    SupportController,
    AfterController,
    OrdersController,
    GrowthController,
    FinanceController,
  ],
  providers: [
    SharedDb,
    AssistanceService,
    Live,
    LocalCarrier,
    SharedDrafts,
    { provide: DraftService, useExisting: SharedDrafts },
    SharedGrants,
    { provide: DelegationService, useExisting: SharedGrants },
    SharedSupport,
    { provide: SupportService, useExisting: SharedSupport },
    SharedOrders,
    { provide: OrdersService, useExisting: SharedOrders },
    SharedAfter,
    { provide: AfterService, useExisting: SharedAfter },
    SharedFinance,
    { provide: FinanceService, useExisting: SharedFinance },
    SharedGrowth,
    { provide: GrowthService, useExisting: SharedGrowth },
  ],
})
export class SharedModule {}
