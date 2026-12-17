import { Module } from "@nestjs/common";
import { AfterService } from "./after.service";
import { AfterController } from "./after.controller";
import { Live } from "./live";
@Module({ controllers: [AfterController], providers: [AfterService, Live] })
export class AfterModule {}
