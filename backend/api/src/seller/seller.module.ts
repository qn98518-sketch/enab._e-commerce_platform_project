import {SampleLabelController} from "./sample-label.controller";
import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { SellersController } from "./sellers.controller";
import { ShopAuthorityController } from "./shop-authority.controller";
import { PayoutController } from "./payout.controller";

@Module({
  imports: [DatabaseModule],
  controllers: [SampleLabelController,SellersController, ShopAuthorityController, PayoutController],
})
export class SellerModule {}
