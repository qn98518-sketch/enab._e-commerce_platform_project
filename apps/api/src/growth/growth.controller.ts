import { DocumentQuery } from "../seller/contracts";
import {
  Controller,
  Inject,
  Req,
  Get,
  Query,
  Post,
  Patch,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiParam } from "@nestjs/swagger";
import { z } from "zod";
import { AuthRequest } from "../auth/auth.guard";
import { Input, DocumentBody, Id } from "../seller/contracts";
import { ZodPipe } from "../common/zod.pipe";
import {
  analytics,
  period,
  listing,
  expense,
  changeCost,
  promotion,
  changeOffer,
  review,
  reply,
} from "./contracts";
import { GrowthService } from "./growth.service";
@Controller()
@ApiBearerAuth()
@ApiTags("Growth")
export class GrowthController {
  constructor(@Inject(GrowthService) private readonly service: GrowthService) {}
  @Get("seller/analytics/products")
  @DocumentQuery(analytics)
  analytics(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(analytics)) body: z.infer<typeof analytics>,
  ): ReturnType<GrowthService["analytics"]> {
    return this.service.analytics(req, body);
  }
  @Get("seller/finance/profit")
  @DocumentQuery(period)
  profit(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(period)) body: z.infer<typeof period>,
  ): ReturnType<GrowthService["profit"]> {
    return this.service.profit(req, body);
  }
  @Get("seller/finance/expenses")
  @DocumentQuery(listing)
  costs(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(listing)) body: z.infer<typeof listing>,
  ): ReturnType<GrowthService["costs"]> {
    return this.service.costs(req, body);
  }
  @Post("seller/finance/expenses")
  @DocumentBody(expense)
  cost(
    @Req() req: AuthRequest,
    @Input(expense) body: z.infer<typeof expense>,
  ): ReturnType<GrowthService["cost"]> {
    return this.service.cost(req, body);
  }
  @Patch("seller/finance/expenses/:id")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(changeCost)
  changeCost(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(changeCost) body: z.infer<typeof changeCost>,
  ): ReturnType<GrowthService["cost"]> {
    return this.service.cost(req, body, id);
  }
  @Get("seller/promotions")
  @DocumentQuery(listing)
  offers(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(listing)) body: z.infer<typeof listing>,
  ): ReturnType<GrowthService["offers"]> {
    return this.service.offers(req, body);
  }
  @Post("seller/promotions")
  @DocumentBody(promotion)
  offer(
    @Req() req: AuthRequest,
    @Input(promotion) body: z.infer<typeof promotion>,
  ): ReturnType<GrowthService["offer"]> {
    return this.service.offer(req, body);
  }
  @Patch("seller/promotions/:id")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(changeOffer)
  changeOffer(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(changeOffer) body: z.infer<typeof changeOffer>,
  ): ReturnType<GrowthService["offer"]> {
    return this.service.offer(req, body, id);
  }
  @Post("seller/promotions/:id/stop")
  @ApiParam({ name: "id", format: "uuid" })
  stop(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<GrowthService["stop"]> {
    return this.service.stop(req, id);
  }
  @Get("seller/reviews")
  @DocumentQuery(listing)
  reviews(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(listing)) body: z.infer<typeof listing>,
  ): ReturnType<GrowthService["reviews"]> {
    return this.service.reviews(req, body);
  }
  @Post("local/buyer/reviews")
  @DocumentBody(review)
  review(
    @Req() req: AuthRequest,
    @Input(review) body: z.infer<typeof review>,
  ): ReturnType<GrowthService["review"]> {
    return this.service.review(req, body);
  }
  @Post("seller/reviews/:id/reply")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(reply)
  reply(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(reply) body: z.infer<typeof reply>,
  ): ReturnType<GrowthService["reply"]> {
    return this.service.reply(req, id, body);
  }
}
