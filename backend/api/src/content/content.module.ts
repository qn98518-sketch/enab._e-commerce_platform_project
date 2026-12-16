import { Module } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { PoliciesController } from "./policies.controller";
import { HelpController } from "./help.controller";

@Module({
  imports: [DatabaseModule],
  controllers: [PoliciesController, HelpController],
})
export class ContentModule {}
