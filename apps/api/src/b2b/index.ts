import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Pool } from "pg";
import { createAuthGuard, type AuthRequest } from "../auth-context";
import { WorkspaceContext } from "../workspace/context";
import { B2BService } from "./service";
export function b2bController(pool: Pool) {
  const s = new B2BService(new WorkspaceContext(pool));
  @Controller("b2b")
  @UseGuards(createAuthGuard(pool))
  class B2BController {
    @Post("orders/:id/cancel") cancel(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.cancel(r.auth.id, id, b);
    }
    @Get("mine") mine(@Req() r: AuthRequest) {
      return s.listMine(r.auth.id);
    }
    @Post("policies") policy(@Req() r: AuthRequest, @Body() b: unknown) {
      return s.savePolicy(r.auth.id, b);
    }
    @Patch("policies/:id") editPolicy(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.savePolicy(r.auth.id, b, id);
    }
    @Post("policies/:id/transition") policyTransition(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.policyAction(r.auth.id, id, b);
    }
    @Post("assessments") assessment(@Req() r: AuthRequest, @Body() b: unknown) {
      return s.assessment(r.auth.id, b);
    }
    @Post("assessments/:id/gates") gate(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.gate(r.auth.id, id, b);
    }
    @Post("grants") grant(@Req() r: AuthRequest, @Body() b: unknown) {
      return s.grant(r.auth.id, b);
    }
    @Post("grants/:id/transition") grantTransition(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.grantAction(r.auth.id, id, b);
    }
    @Post("offers") offer(@Req() r: AuthRequest, @Body() b: unknown) {
      return s.offer(r.auth.id, b);
    }
    @Post("offers/:id/transition") offerTransition(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.offerAction(r.auth.id, id, b);
    }
    @Post("rfqs") rfq(@Req() r: AuthRequest, @Body() b: unknown) {
      return s.rfq(r.auth.id, b);
    }
    @Post("quotes") quote(@Req() r: AuthRequest, @Body() b: unknown) {
      return s.quote(r.auth.id, b);
    }
    @Post("quotes/:id/respond") respond(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.respond(r.auth.id, id, b);
    }
  }
  return B2BController;
}
