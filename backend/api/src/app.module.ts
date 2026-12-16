import { Module } from "@nestjs/common";
import { SellerModule } from "./seller/seller.module";
import { CatalogModule } from "./catalog/catalog.module";
import { BuyerModule } from "./buyer/buyer.module";
import { ContentModule } from "./content/content.module";
import { SupportModule } from "./support/support.module";

@Module({
  imports: [
    SellerModule,
    CatalogModule,
    BuyerModule,
    ContentModule,
    SupportModule,
  ],
})
export class AppModule {}
