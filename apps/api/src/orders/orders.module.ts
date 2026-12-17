import { InventoryController } from "../inventory/legacy/inventory.controller";
import { InventoryService } from "../inventory/legacy/inventory.service";
import { Module } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { OrdersController } from "./orders.controller";
import { LocalCarrier } from "./carrier";
@Module({
  controllers: [OrdersController, InventoryController],
  providers: [OrdersService, LocalCarrier, InventoryService],
})
export class OrdersModule {}
