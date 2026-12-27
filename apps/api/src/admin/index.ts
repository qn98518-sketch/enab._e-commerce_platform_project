import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Pool } from "pg";
import { createAuthGuard, type AuthRequest } from "../auth-context";
import { WorkspaceContext } from "../workspace/context";
import { verifiedSessionId } from "../session-policy";
import { WorkflowService } from "./workflows";
import { AdminService } from "./service";
import { AdminTrial } from "./trial";
import { AdminCatalog } from "./catalog";
export function adminController(pool: Pool) {
  const trial = new AdminTrial(new WorkspaceContext(pool));
  const workflows = new WorkflowService(new WorkspaceContext(pool));
  const service = new AdminService(new WorkspaceContext(pool)),
    catalog = new AdminCatalog(new WorkspaceContext(pool));
  @Controller("admin")
  @UseGuards(createAuthGuard(pool))
  class AdminController {
    @Post("catalog/categories") createCategory(
      @Req() r: AuthRequest,
      @Body() b: unknown,
    ) {
      return catalog.category(r.auth.id, b);
    }
    @Patch("catalog/categories/:id") editCategory(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return catalog.category(r.auth.id, b, id);
    }
    @Post("catalog/:kind/:id/state") catalogState(
      @Req() r: AuthRequest,
      @Param("kind") kind: string,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return catalog.state(r.auth.id, kind, id, b);
    }
    @Post("catalog/skus/:id/stock") stock(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return catalog.stock(r.auth.id, id, b);
    }
    @Get("access") async access(@Req() r: AuthRequest) {
      return {
        ...(await service.access(r.auth.id, {
          session: verifiedSessionId(r.auth.token, r.auth.user.id),
          expires: r.auth.expiresAt,
        })),
        actor: {
          id: r.auth.id,
          displayName: r.auth.displayName,
          email: r.auth.email,
        },
      };
    }
    @Get("options/:screen") options(
      @Req() r: AuthRequest,
      @Param("screen") screen: string,
    ) {
      return workflows.options(r.auth.id, screen);
    }
    @Get("practice") practice(@Req() r: AuthRequest) {
      return trial.run(r.auth.id);
    }
    @Post("practice") rehearse(@Req() r: AuthRequest, @Body() b: unknown) {
      return trial.run(r.auth.id, b);
    }
    @Get("requests") mine(@Req() r: AuthRequest) {
      return workflows.mine(r.auth.id);
    }
    @Post("workflows") workflow(@Req() r: AuthRequest, @Body() body: unknown) {
      return workflows.command(r.auth.id, body);
    }
    @Get("people") people(@Req() r: AuthRequest, @Query() q: unknown) {
      return service.people(r.auth.id, q);
    }
    @Get("summary") summary(@Req() r: AuthRequest) {
      return service.summary(r.auth.id);
    }
    @Get("tables/:screen") list(
      @Req() r: AuthRequest,
      @Param("screen") s: string,
      @Query() q: unknown,
    ) {
      return service.list(r.auth.id, s, q);
    }
    @Post("accounts/:id/status") status(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.accountStatus(r.auth.id, id, b);
    }
    @Post("role-grants") grant(@Req() r: AuthRequest, @Body() b: unknown) {
      return service.grant(r.auth.id, b);
    }
    @Post("role-grants/:id/revoke") revoke(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return service.revoke(r.auth.id, id, b);
    }
  }
  return AdminController;
}
