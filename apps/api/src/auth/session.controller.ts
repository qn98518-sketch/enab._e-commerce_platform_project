import { Controller, Delete, Get, Inject, Param, Req } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiParam,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
} from "@nestjs/swagger";
import { z } from "zod";
import { PolicyService } from "../authorization/policy.service";
import { ZodPipe } from "../common/zod.pipe";
import { AuthRequest } from "./auth.guard";
import { SessionService } from "./session.service";

@Controller()
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  description: "Missing, expired, invalid or revoked session",
})
export class SessionController {
  constructor(
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(PolicyService) private readonly policy: PolicyService,
  ) {}
  @Get("me")
  @ApiOkResponse({ description: "Verified local identity in data.userId" })
  me(@Req() req: AuthRequest): { userId: string } {
    return { userId: req.actor.userId };
  }
  @Get("stores/:storeId/access")
  @ApiOkResponse({ description: "Membership in data.storeId and data.role" })
  @ApiParam({ name: "storeId", format: "uuid" })
  @ApiForbiddenResponse({ description: "No membership" })
  async access(
    @Req() req: AuthRequest,
    @Param(new ZodPipe(z.strictObject({ storeId: z.uuid() })))
    params: { storeId: string },
  ): Promise<{ storeId: string; role: string }> {
    const role = await this.policy.requireMembership(
      req.actor.userId,
      params.storeId,
      ["owner", "staff"],
    );
    return { storeId: params.storeId, role };
  }
  @Delete("me/session")
  @ApiOkResponse({ description: "Session invalidated, data.revoked is true" })
  async logout(@Req() req: AuthRequest): Promise<{ revoked: boolean }> {
    await this.sessions.revoke(req.actor, req.requestId);
    return { revoked: true };
  }
}
