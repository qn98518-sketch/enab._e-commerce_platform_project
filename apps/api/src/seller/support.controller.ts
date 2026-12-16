import { Controller, Get, Post, Put, Inject, Req } from "@nestjs/common";
import { ApiBearerAuth, ApiParam, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { AuthRequest } from "../auth/auth.guard";
import { SupportService } from "./support.service";
import {
  Input,
  DocumentBody,
  Id,
  Paging,
  Page,
  preference,
  ticket,
  reply,
  response,
} from "./contracts";

@Controller()
@ApiBearerAuth()
@ApiTags("Seller support")
export class SupportController {
  constructor(
    @Inject(SupportService) private readonly support: SupportService,
  ) {}
  @Get("seller/preferences")
  preferences(
    @Req() ctx: AuthRequest,
  ): ReturnType<SupportService["preference"]> {
    return this.support.preference(ctx.actor.userId);
  }
  @Put("seller/preferences")
  @DocumentBody(preference)
  save(
    @Req() ctx: AuthRequest,
    @Input(preference) body: z.infer<typeof preference>,
  ): ReturnType<SupportService["savePreference"]> {
    return this.support.savePreference(ctx.actor.userId, body.simple);
  }
  @Post("seller/tickets")
  @DocumentBody(ticket)
  createTicket(
    @Req() ctx: AuthRequest,
    @Input(ticket) body: z.infer<typeof ticket>,
  ): ReturnType<SupportService["create"]> {
    return this.support.create(ctx, body);
  }
  @Get("seller/tickets")
  tickets(
    @Req() ctx: AuthRequest,
    @Paging() page: Page,
  ): ReturnType<SupportService["list"]> {
    return this.support.list(ctx, page);
  }
  @Get("seller/tickets/:id")
  @ApiParam({ name: "id", format: "uuid" })
  thread(
    @Req() ctx: AuthRequest,
    @Id() id: string,
    @Paging() page: Page,
  ): ReturnType<SupportService["thread"]> {
    return this.support.thread(ctx, id, page);
  }
  @Post("seller/tickets/:id/messages")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(reply)
  supplement(
    @Req() ctx: AuthRequest,
    @Id() id: string,
    @Input(reply) body: z.infer<typeof reply>,
  ): ReturnType<SupportService["append"]> {
    return this.support.append(ctx, id, body);
  }
  @Get("support/tickets/:id")
  @ApiParam({ name: "id", format: "uuid" })
  agentThread(
    @Req() ctx: AuthRequest,
    @Id() id: string,
    @Paging() page: Page,
  ): ReturnType<SupportService["thread"]> {
    return this.support.thread(ctx, id, page, true);
  }
  @Post("support/tickets/:id/messages")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(response)
  respond(
    @Req() ctx: AuthRequest,
    @Id() id: string,
    @Input(response) body: z.infer<typeof response>,
  ): ReturnType<SupportService["append"]> {
    return this.support.append(ctx, id, body);
  }
}
