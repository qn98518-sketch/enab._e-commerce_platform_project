import {
  Controller,
  Inject,
  Post,
  Patch,
  Get,
  Req,
  HttpCode,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiParam } from "@nestjs/swagger";
import { z } from "zod";
import { AuthRequest } from "../auth/auth.guard";
import { settings } from "../config";
import {
  Input,
  DocumentBody,
  Id,
  Paging,
  Page,
  invitation,
  accept,
  revoke,
  draft,
  edit,
  revision,
} from "./contracts";
import { DelegationService } from "./delegation.service";
import { DraftService } from "./draft.service";
const PathId = () => ApiParam({ name: "id", format: "uuid" });
@Controller()
@ApiBearerAuth()
@ApiTags("Draft access")
export class SellerController {
  constructor(
    @Inject(DelegationService) private readonly grants: DelegationService,
    @Inject(DraftService) private readonly drafts: DraftService,
  ) {}
  @Get("seller/delegation-options")
  options(): { inviteHours: number; grantDays: number[] } {
    const config = settings();
    return { inviteHours: config.INVITE_HOURS, grantDays: config.GRANT_DAYS };
  }
  @Post("seller/drafts")
  @DocumentBody(draft)
  create(
    @Req() ctx: AuthRequest,
    @Input(draft) body: z.infer<typeof draft>,
  ): ReturnType<DraftService["create"]> {
    return this.drafts.create(ctx, body);
  }
  @Get("seller/drafts/:id")
  @PathId()
  read(
    @Req() ctx: AuthRequest,
    @Id() id: string,
  ): ReturnType<DraftService["read"]> {
    return this.drafts.read(ctx, id);
  }
  @Patch("seller/drafts/:id")
  @PathId()
  @DocumentBody(edit)
  update(
    @Req() ctx: AuthRequest,
    @Id() id: string,
    @Input(edit) body: z.infer<typeof edit>,
  ): ReturnType<DraftService["update"]> {
    return this.drafts.update(ctx, id, body);
  }
  @Post("seller/drafts/:id/complete")
  @PathId()
  @DocumentBody(revision)
  @HttpCode(200)
  complete(
    @Req() ctx: AuthRequest,
    @Id() id: string,
    @Input(revision) body: z.infer<typeof revision>,
  ): ReturnType<DraftService["complete"]> {
    return this.drafts.complete(ctx, id, body.revision);
  }
  @Post("seller/delegations")
  @DocumentBody(invitation)
  invite(
    @Req() ctx: AuthRequest,
    @Input(invitation) body: z.infer<typeof invitation>,
  ): ReturnType<DelegationService["invite"]> {
    return this.grants.invite(ctx, body);
  }
  @Get("seller/delegations")
  list(
    @Req() ctx: AuthRequest,
    @Paging() page: Page,
  ): ReturnType<DelegationService["list"]> {
    return this.grants.list(ctx, page);
  }
  @Get("seller/delegations/:id")
  @PathId()
  detail(
    @Req() ctx: AuthRequest,
    @Id() id: string,
  ): ReturnType<DelegationService["detail"]> {
    return this.grants.detail(ctx, id);
  }
  @Get("seller/delegations/:id/audit")
  @PathId()
  audit(
    @Req() ctx: AuthRequest,
    @Id() id: string,
    @Paging() page: Page,
  ): ReturnType<DelegationService["history"]> {
    return this.grants.history(ctx, id, page);
  }
  @Post("delegations/:id/accept")
  @PathId()
  @HttpCode(200)
  @DocumentBody(accept)
  accept(
    @Req() ctx: AuthRequest,
    @Id() id: string,
    @Input(accept) body: z.infer<typeof accept>,
  ): ReturnType<DelegationService["accept"]> {
    return this.grants.accept(ctx, id, body.token);
  }
  @Post("seller/delegations/:id/revoke")
  @PathId()
  @HttpCode(200)
  @DocumentBody(revoke)
  revoke(
    @Req() ctx: AuthRequest,
    @Id() id: string,
    @Input(revoke) body: z.infer<typeof revoke>,
  ): ReturnType<DelegationService["revoke"]> {
    return this.grants.revoke(ctx, id, body.reason);
  }
}
