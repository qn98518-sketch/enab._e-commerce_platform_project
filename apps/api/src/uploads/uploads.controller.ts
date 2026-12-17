import {
  BadRequestException,
  CanActivate,
  Controller,
  ExecutionContext,
  Inject,
  Injectable,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { AuthRequest } from "../auth/auth.guard";
import { Id } from "../seller/contracts";
import { uploadBytes } from "./image";
import { UploadsService } from "./uploads.service";

@Injectable()
export class OwnerImageUploadGuard implements CanActivate {
  constructor(
    @Inject(UploadsService) private readonly uploads: UploadsService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) throw new BadRequestException();
    // Guards run before the multipart interceptor buffers the upload.
    await this.uploads.authorize(req, id.data);
    return true;
  }
}

@Controller()
@ApiTags("Phase 1 draft images")
@ApiBearerAuth()
export class UploadsController {
  constructor(
    @Inject(UploadsService) private readonly uploads: UploadsService,
  ) {}

  @Post("seller/drafts/:id/image-uploads")
  @ApiConsumes("multipart/form-data")
  @UseGuards(OwnerImageUploadGuard)
  @UseInterceptors(
    FileInterceptor("image", {
      limits: { fileSize: uploadBytes, files: 1, fields: 0, parts: 2 },
    }),
  )
  upload(
    @Req() req: AuthRequest,
    @Id() draftId: string,
    @UploadedFile() file?: { buffer: Buffer; mimetype: string },
  ) {
    if (!file?.buffer) throw new BadRequestException();
    return this.uploads.quarantine(req, draftId, file.buffer, file.mimetype);
  }
}
