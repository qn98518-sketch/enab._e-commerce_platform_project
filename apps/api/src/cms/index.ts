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
import { CmsService } from "./service";
export function cmsControllers(pool: Pool) {
  const s = new CmsService(new WorkspaceContext(pool));
  @Controller("cms")
  class PublicCmsController {
    @Get("public") list(@Query() q: unknown) {
      return s.publicList(q);
    }
  }
  @Controller("cms")
  @UseGuards(createAuthGuard(pool))
  class CmsController {
    @Get("subjects") subjects(@Req() r: AuthRequest, @Query() q: unknown) {
      return s.subjects(r.auth.id, q);
    }
    @Get("consents") consents(@Req() r: AuthRequest) {
      return s.consents(r.auth.id);
    }
    @Get("entries") list(@Req() r: AuthRequest, @Query() q: unknown) {
      return s.list(r.auth.id, q);
    }
    @Get("entries/:id") preview(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return s.preview(r.auth.id, id);
    }
    @Get("entries/:id/history") history(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return s.history(r.auth.id, id);
    }
    @Post("entries") create(@Req() r: AuthRequest, @Body() b: unknown) {
      return s.save(r.auth.id, b);
    }
    @Patch("entries/:id") save(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.save(r.auth.id, b, id);
    }
    @Post("entries/:id/decision") action(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.action(r.auth.id, id, b);
    }
    @Post("entries/:id/consents") consent(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.consent(r.auth.id, id, b);
    }
    @Post("consents/:id/withdraw") withdraw(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.withdraw(r.auth.id, id, b);
    }
  }
  return [PublicCmsController, CmsController];
}
