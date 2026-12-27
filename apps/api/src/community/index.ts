import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Pool } from "pg";
import { createAuthGuard, type AuthRequest } from "../auth-context";
import { WorkspaceContext } from "../workspace/context";
import { CommunityBoard } from "./board";
import { CommunityService } from "./service";
export function communityController(pool: Pool) {
  const s = new CommunityService(new WorkspaceContext(pool));
  const board = new CommunityBoard(s.ctx);
  @Controller("community")
  @UseGuards(createAuthGuard(pool))
  class CommunityController {
    @Get("board") board(@Req() r: AuthRequest, @Query() q: unknown) {
      return board.browse(r.auth.id, q);
    }
    @Get("mine") mine(@Req() r: AuthRequest) {
      return board.mine(r.auth.id);
    }
    @Get("queue") queue(@Req() r: AuthRequest) {
      return board.queue(r.auth.id);
    }
    @Post("posts/:id/react") react(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return board.react(r.auth.id, id, b);
    }
    @Get("feed") feed(@Req() r: AuthRequest, @Query() q: unknown) {
      return s.feed(r.auth.id, q);
    }
    @Post("records") create(@Req() r: AuthRequest, @Body() b: unknown) {
      return s.create(r.auth.id, b);
    }
    @Post("records/:id/moderate") moderate(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.moderate(r.auth.id, id, b);
    }
    @Post("groups/:id/membership") membership(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.membership(r.auth.id, id, b);
    }
    @Post("tags") tag(@Req() r: AuthRequest, @Body() b: unknown) {
      return s.tag(r.auth.id, b);
    }
    @Post("tags/:id/decision") tagDecision(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.tagDecision(r.auth.id, id, b);
    }
    @Post("sanctions") sanction(@Req() r: AuthRequest, @Body() b: unknown) {
      return s.sanction(r.auth.id, b);
    }
    @Post("sanctions/:id/revoke") revoke(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.revokeSanction(r.auth.id, id, b);
    }
    @Post("lives") live(@Req() r: AuthRequest, @Body() b: unknown) {
      return s.live(r.auth.id, b);
    }
    @Post("lives/:id/decision") liveDecision(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.liveDecision(r.auth.id, id, b);
    }
    @Post("lives/:id/start") start(
      @Req() r: AuthRequest,
      @Param("id") id: string,
    ) {
      return s.startLive(r.auth.id, id);
    }
  }
  return CommunityController;
}

export function publicCommunityController(pool: Pool) {
  const board = new CommunityBoard(new WorkspaceContext(pool));
  @Controller("community/public")
  class PublicCommunityController {
    @Get("board") browse(@Query() q: unknown) {
      return board.browse(null, q);
    }
  }
  return PublicCommunityController;
}
