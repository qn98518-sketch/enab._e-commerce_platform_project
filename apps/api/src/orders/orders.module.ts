import { Module } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { OrdersController } from "./orders.controller";
import { LocalCarrier } from "./carrier";
@Module({
  controllers: [OrdersController],
  providers: [OrdersService, LocalCarrier],
})
export class OrdersModule {}
