import {
  Controller,
  Delete,
  Get,
  Inject,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import { ApiBearerAuth } from "@nestjs/swagger";
import { AuthRequest } from "../auth/auth.guard";
import { Id, Input } from "../seller/contracts";
import {
  approval,
  choice,
  cleanup,
  PrivacyService,
  type Approval,
  type Choice,
  type Cleanup,
} from "./privacy.service";

@Controller()
@ApiBearerAuth()
export class PrivacyController {
  constructor(
    @Inject(PrivacyService) private readonly privacy: PrivacyService,
  ) {}

  @Get("me/consents")
  list(@Req() req: AuthRequest) {
    return this.privacy.list(req);
  }

  @Post("me/consents")
  grant(@Req() req: AuthRequest, @Input(choice) body: Choice) {
    return this.privacy.grant(req, body);
  }

  @Delete("me/consents/:id")
  withdraw(@Req() req: AuthRequest, @Id() id: string) {
    return this.privacy.withdraw(req, id);
  }

  @Get("operations/privacy/consents/:id/retention")
  review(@Req() req: AuthRequest, @Id() id: string) {
    return this.privacy.review(req, id);
  }

  @Patch("operations/privacy/consents/:id/retention")
  retention(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(approval) body: Approval,
  ) {
    return this.privacy.approve(req, id, body);
  }

  @Post("operations/privacy/consents/cleanup")
  due(@Req() req: AuthRequest, @Input(cleanup) body: Cleanup) {
    return this.privacy.cleanup(req, body);
  }
}
