import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Pool } from "pg";
import { createAuthGuard, type AuthRequest } from "../auth-context";
import { WorkspaceContext } from "../workspace/context";
import { AcademyService } from "./service";
import { AcademyLearner } from "./learner";
export function academyController(pool: Pool) {
  const s = new AcademyService(new WorkspaceContext(pool)),
    learner = new AcademyLearner(new WorkspaceContext(pool));
  @Controller("academy")
  @UseGuards(createAuthGuard(pool))
  class AcademyController {
    @Get("mine") mine(@Req() r: AuthRequest) {
      return learner.mine(r.auth.id);
    }
    @Get("learn/:id") learn(@Req() r: AuthRequest, @Param("id") id: string) {
      return learner.detail(r.auth.id, id);
    }
    @Get("schedule") schedule(@Req() r: AuthRequest) {
      return learner.schedule(r.auth.id);
    }
    @Get("support") supportList(@Req() r: AuthRequest) {
      return learner.supportList(r.auth.id);
    }
    @Post("support") support(@Req() r: AuthRequest, @Body() b: unknown) {
      return learner.support(r.auth.id, b);
    }
    @Post("registrations/:id/cancel") cancel(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return learner.cancelRegistration(r.auth.id, id, b);
    }
    @Patch("enrollments/:id/units/:unit/state") state(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Param("unit") u: string,
      @Body() b: unknown,
    ) {
      return learner.state(r.auth.id, id, u, b);
    }
    @Post("enrollments/:id/units/:unit/quiz") quiz(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Param("unit") u: string,
      @Body() b: unknown,
    ) {
      return learner.quiz(r.auth.id, id, u, b);
    }

    @Post("registrations/:id/transition") registrationAction(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.registrationAction(r.auth.id, id, b);
    }
    @Post("certificates/:id/revoke") revokeCertificate(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.revokeCertificate(r.auth.id, id, b);
    }
    @Post("feedback/:id/transition") feedbackAction(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.feedbackAction(r.auth.id, id, b);
    }
    @Get("catalog") catalog(@Req() r: AuthRequest) {
      return s.publicCatalog(r.auth.id);
    }
    @Get("courses/:id") course(@Req() r: AuthRequest, @Param("id") id: string) {
      return learner.detail(r.auth.id, id);
    }
    @Post("courses/:id/enroll") enroll(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.enroll(r.auth.id, id, b);
    }
    @Post("enrollments/:id/units/:unit/complete") complete(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Param("unit") u: string,
      @Body() b: unknown,
    ) {
      return s.complete(r.auth.id, id, u, b);
    }
    @Post("enrollments/:id/units/:unit/submit") submit(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Param("unit") u: string,
      @Body() b: unknown,
    ) {
      return s.submit(r.auth.id, id, u, b);
    }
    @Post("enrollments/:id/feedback") feedback(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.feedback(r.auth.id, id, b);
    }
    @Post("workshops/:id/register") register(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.register(r.auth.id, id, b);
    }
    @Get("manage/:entity") list(
      @Req() r: AuthRequest,
      @Param("entity") e: string,
      @Query() q: unknown,
    ) {
      return s.list(r.auth.id, e, q);
    }
    @Post("manage/:entity") create(
      @Req() r: AuthRequest,
      @Param("entity") e: string,
      @Body() b: unknown,
    ) {
      return s.save(r.auth.id, e, b);
    }
    @Patch("manage/:entity/:id") edit(
      @Req() r: AuthRequest,
      @Param("entity") e: string,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.save(r.auth.id, e, b, id);
    }
    @Post("resources/:id/transition") transition(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.lifecycle(r.auth.id, id, b);
    }
    @Post("submissions/:id/grade") grade(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.grade(r.auth.id, id, b);
    }
    @Post("enrollments/:id/certificate") certificate(
      @Req() r: AuthRequest,
      @Param("id") id: string,
      @Body() b: unknown,
    ) {
      return s.certificate(r.auth.id, id, b);
    }
  }
  return AcademyController;
}

export function academyPublicController(pool: Pool) {
  const learner = new AcademyLearner(new WorkspaceContext(pool));
  @Controller("academy/public")
  class AcademyPublicController {
    @Get("catalog") catalog(@Query() q: unknown) {
      return learner.catalog(q);
    }
    @Get("courses/:id") course(@Param("id") id: string) {
      return learner.overview(id);
    }
    @Get("workshops") workshops() {
      return learner.workshops();
    }
  }
  return AcademyPublicController;
}
