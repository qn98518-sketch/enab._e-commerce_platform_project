import { DocumentQuery } from "../seller/contracts";
import { Controller, Inject, Req, Get, Query, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiParam } from "@nestjs/swagger";
import { z } from "zod";
import { AuthRequest } from "../auth/auth.guard";
import { Id, Input, DocumentBody } from "../seller/contracts";
import { ZodPipe } from "../common/zod.pipe";
import {
  period,
  listing,
  dispute,
  create,
  resolve,
  payout,
  callback,
} from "./contracts";
import { FinanceService } from "./finance.service";
@Controller()
@ApiBearerAuth()
@ApiTags("Finance")
export class FinanceController {
  constructor(
    @Inject(FinanceService) private readonly service: FinanceService,
  ) {}
  @Get("seller/finance/summary")
  @DocumentQuery(period)
  summary(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(period)) body: z.infer<typeof period>,
  ): ReturnType<FinanceService["summary"]> {
    return this.service.summary(req, body);
  }
  @Get("seller/finance/transactions")
  @DocumentQuery(listing)
  transactions(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(listing)) body: z.infer<typeof listing>,
  ): ReturnType<FinanceService["list"]> {
    return this.service.list(req, body, "transactions");
  }
  @Get("seller/finance/settlements")
  @DocumentQuery(listing)
  settlements(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(listing)) body: z.infer<typeof listing>,
  ): ReturnType<FinanceService["list"]> {
    return this.service.list(req, body, "settlements");
  }
  @Get("seller/finance/payouts")
  @DocumentQuery(listing)
  payouts(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(listing)) body: z.infer<typeof listing>,
  ): ReturnType<FinanceService["list"]> {
    return this.service.list(req, body, "payouts");
  }
  @Get("seller/finance/reconciliation-cases")
  @DocumentQuery(listing)
  cases(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(listing)) body: z.infer<typeof listing>,
  ): ReturnType<FinanceService["list"]> {
    return this.service.list(req, body, "cases");
  }
  @Get("seller/finance/settlements/:id")
  @ApiParam({ name: "id", format: "uuid" })
  settlementsDetail(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<FinanceService["detail"]> {
    return this.service.detail(req, id, "settlements");
  }
  @Get("seller/finance/payouts/:id")
  @ApiParam({ name: "id", format: "uuid" })
  payoutsDetail(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<FinanceService["detail"]> {
    return this.service.detail(req, id, "payouts");
  }
  @Post("seller/finance/reconciliation-cases")
  @DocumentBody(dispute)
  dispute(
    @Req() req: AuthRequest,
    @Input(dispute) body: z.infer<typeof dispute>,
  ): ReturnType<FinanceService["dispute"]> {
    return this.service.dispute(req, body);
  }
  @Post("local/finance/settlements")
  @DocumentBody(create)
  create(
    @Req() req: AuthRequest,
    @Input(create) body: z.infer<typeof create>,
  ): ReturnType<FinanceService["create"]> {
    return this.service.create(req, body);
  }
  @Post("local/finance/cases/:id/resolve")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(resolve)
  resolve(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(resolve) body: z.infer<typeof resolve>,
  ): ReturnType<FinanceService["resolve"]> {
    return this.service.resolve(req, id, body);
  }
  @Post("local/finance/settlements/:id/payout")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(payout)
  payout(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(payout) body: z.infer<typeof payout>,
  ): ReturnType<FinanceService["payout"]> {
    return this.service.payout(req, id, body);
  }
  @Post("local/finance/payouts/:id/callback")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(callback)
  callback(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(callback) body: z.infer<typeof callback>,
  ): ReturnType<FinanceService["callback"]> {
    return this.service.callback(req, id, body);
  }
}
