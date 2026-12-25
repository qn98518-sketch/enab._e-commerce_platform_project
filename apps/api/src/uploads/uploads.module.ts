import { Module } from "@nestjs/common";
import { UploadsController, OwnerImageUploadGuard } from "./uploads.controller";
import { UploadsService } from "./uploads.service";

@Module({
  controllers: [UploadsController],
  providers: [UploadsService, OwnerImageUploadGuard],
})
export class UploadsModule {}
