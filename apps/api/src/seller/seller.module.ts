import { Module } from "@nestjs/common";
import { SellerController } from "./seller.controller";
import { DraftService } from "./draft.service";
import { DelegationService } from "./delegation.service";
import { SupportController } from "./support.controller";
import { SupportService } from "./support.service";
@Module({
  controllers: [SellerController, SupportController],
  providers: [DraftService, DelegationService, SupportService],
})
export class SellerModule {}
