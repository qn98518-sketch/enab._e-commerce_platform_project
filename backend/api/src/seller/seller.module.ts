import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { SellersController } from "./sellers.controller";
import { ShopAuthorityController } from "./shop-authority.controller";
import { PayoutController } from "./payout.controller";

@Module({
  imports: [DatabaseModule],
  controllers: [SellersController, ShopAuthorityController, PayoutController],
})
export class SellerModule {}
