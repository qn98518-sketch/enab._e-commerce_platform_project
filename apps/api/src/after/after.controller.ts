import { DocumentQuery } from "../seller/contracts";
import {
  Controller,
  Headers,
  Inject,
  Req,
  Post,
  Get,
  Query,
  Patch,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiParam, ApiHeader } from "@nestjs/swagger";
import { z } from "zod";
import { AuthRequest } from "../auth/auth.guard";
import { Input, DocumentBody, Id } from "../seller/contracts";
import { ZodPipe } from "../common/zod.pipe";
import {
  claim,
  page,
  answer,
  evidence,
  decision,
  message,
  messagePage,
  template,
  verification,
} from "./contracts";
import { AfterService } from "./after.service";
@Controller()
@ApiBearerAuth()
@ApiTags("After")
export class AfterController {
  constructor(@Inject(AfterService) private readonly service: AfterService) {}
  @Post("local/buyer/returns")
  @DocumentBody(claim)
  claim(
    @Req() req: AuthRequest,
    @Input(claim) body: z.infer<typeof claim>,
  ): ReturnType<AfterService["claim"]> {
    return this.service.claim(req, body);
  }
  @Get("seller/returns")
  @DocumentQuery(page)
  returns(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(page)) body: z.infer<typeof page>,
  ): ReturnType<AfterService["returns"]> {
    return this.service.returns(req, body);
  }
  @Get("seller/returns/:id")
  @ApiParam({ name: "id", format: "uuid" })
  detail(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<AfterService["detail"]> {
    return this.service.detail(req, id);
  }
  @Post("seller/returns/:id/respond")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(answer)
  respond(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(answer) body: z.infer<typeof answer>,
  ): ReturnType<AfterService["respond"]> {
    return this.service.respond(req, id, body);
  }
  @Post("seller/returns/:id/evidence")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(evidence)
  evidence(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(evidence) body: z.infer<typeof evidence>,
  ): ReturnType<AfterService["evidence"]> {
    return this.service.evidence(req, id, body);
  }
  @Post("local/operations/returns/:id/decision")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(decision)
  decide(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(decision) body: z.infer<typeof decision>,
  ): ReturnType<AfterService["decide"]> {
    return this.service.decide(req, id, body);
  }
  @Post("local/finance/returns/:id/settle")
  @ApiHeader({
    name: "Idempotency-Key",
    required: false,
    description:
      "UUID used to safely replay a settlement. Defaults to the return ID.",
  })
  @ApiParam({ name: "id", format: "uuid" })
  settle(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Headers("idempotency-key") key: unknown,
  ): ReturnType<AfterService["settle"]> {
    const parsedKey = new ZodPipe(z.uuid().optional()).transform(key);
    return this.service.settle(req, id, parsedKey ?? id);
  }
  @Get("seller/conversations")
  @DocumentQuery(page)
  conversations(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(page)) body: z.infer<typeof page>,
  ): ReturnType<AfterService["conversations"]> {
    return this.service.conversations(req, body);
  }
  @Get("seller/conversations/:id/messages")
  @DocumentQuery(messagePage)
  @ApiParam({ name: "id", format: "uuid" })
  messages(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Query(new ZodPipe(messagePage)) body: z.infer<typeof messagePage>,
  ): ReturnType<AfterService["messages"]> {
    return this.service.messages(req, id, body, false);
  }
  @Post("seller/conversations/:id/messages")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(message)
  send(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(message) body: z.infer<typeof message>,
  ): ReturnType<AfterService["send"]> {
    return this.service.send(req, id, body, false);
  }
  @Patch("seller/conversations/:id/messages/read")
  @ApiParam({ name: "id", format: "uuid" })
  read(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<AfterService["read"]> {
    return this.service.read(req, id, false);
  }
  @Get("local/buyer/conversations/:id/messages")
  @DocumentQuery(messagePage)
  @ApiParam({ name: "id", format: "uuid" })
  messagesAsBuyer(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Query(new ZodPipe(messagePage)) body: z.infer<typeof messagePage>,
  ): ReturnType<AfterService["messages"]> {
    return this.service.messages(req, id, body, true);
  }
  @Post("local/buyer/conversations/:id/messages")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(message)
  sendAsBuyer(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(message) body: z.infer<typeof message>,
  ): ReturnType<AfterService["send"]> {
    return this.service.send(req, id, body, true);
  }
  @Patch("local/buyer/conversations/:id/messages/read")
  @ApiParam({ name: "id", format: "uuid" })
  readAsBuyer(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<AfterService["read"]> {
    return this.service.read(req, id, true);
  }
  @Get("seller/quick-replies")
  @DocumentQuery(page)
  templates(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(page)) body: z.infer<typeof page>,
  ): ReturnType<AfterService["templates"]> {
    return this.service.templates(req, body);
  }
  @Post("seller/quick-replies")
  @DocumentBody(template)
  createTemplate(
    @Req() req: AuthRequest,
    @Input(template) body: z.infer<typeof template>,
  ): ReturnType<AfterService["createTemplate"]> {
    return this.service.createTemplate(req, body);
  }
  @Post("local/operations/stores/:id/verification")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(verification)
  verification(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(verification) body: z.infer<typeof verification>,
  ): ReturnType<AfterService["verification"]> {
    return this.service.verification(req, id, body.eventId);
  }
  @Get("seller/notifications")
  @DocumentQuery(page)
  notifications(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(page)) body: z.infer<typeof page>,
  ): ReturnType<AfterService["notifications"]> {
    return this.service.notifications(req, body);
  }
  @Patch("seller/notifications/:id/read")
  @ApiParam({ name: "id", format: "uuid" })
  mark(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<AfterService["mark"]> {
    return this.service.mark(req, id);
  }
  @Post("seller/notifications/read-all")
  markAll(@Req() req: AuthRequest): ReturnType<AfterService["mark"]> {
    return this.service.mark(req);
  }
}
