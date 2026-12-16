import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { SupportController } from "./support.controller";
import { NotificationsController } from "./notifications.controller";

@Module({
  imports: [DatabaseModule],
  controllers: [SupportController, NotificationsController],
})
export class SupportModule {}
