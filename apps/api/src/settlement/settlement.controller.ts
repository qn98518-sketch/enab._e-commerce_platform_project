import { Controller, Get, Headers, Inject, Post, Req } from "@nestjs/common";
import { Request } from "express";
import { AuthRequest, Public } from "../auth/auth.guard";
import { Id, Input } from "../seller/contracts";
import { capture, Capture, timeout } from "./contracts";
import { SettlementService } from "./settlement.service";

@Controller()
export class SettlementController {
  constructor(
    @Inject(SettlementService) private readonly service: SettlementService,
  ) {}

  @Public()
  @Post("local/partner/payment-events")
  capture(
    @Req() req: Request & { requestId: string },
    @Headers("x-enab-signature") signature: string | undefined,
    @Input(capture) event: Capture,
  ) {
    return this.service.capture(event, signature, req.requestId);
  }

  @Get("local/buyer/orders/:id/payment")
  buyerStatus(@Req() req: AuthRequest, @Id() id: string) {
    return this.service.buyerStatus(req, id);
  }

  @Post("local/finance/orders/:id/payment-timeouts")
  timeout(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(timeout) body: { attemptId: string },
  ) {
    return this.service.timeout(req, id, body.attemptId);
  }

  @Get("local/finance/orders/:id/reconciliation")
  reconcile(@Req() req: AuthRequest, @Id() id: string) {
    return this.service.reconcile(req, id);
  }
}
