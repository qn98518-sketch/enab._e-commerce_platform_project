import { PersonalizationController } from "./personalization.controller";
import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { PreferencesController } from "./preferences.controller";

@Module({
  imports: [DatabaseModule],
  controllers: [PreferencesController, PersonalizationController],
})
export class BuyerModule {}
