import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  Inject,
  Post,
  Req,
} from "@nestjs/common";
import { ApiBearerAuth, ApiHeader, ApiTags } from "@nestjs/swagger";
import { z } from "zod";
import { AuthRequest } from "../../auth/auth.guard";
import { DocumentBody, Id, Input } from "../../seller/contracts";
import { InventoryService } from "./inventory.service";

const reservation = z.strictObject({
  storeId: z.uuid().toLowerCase(),
  recipient: z.string().trim().min(1).max(160),
  deliveryAddress: z.string().trim().min(1).max(500),
  lines: z
    .array(
      z.strictObject({
        skuId: z.uuid().toLowerCase(),
        quantity: z.number().int().min(1).max(999),
      }),
    )
    .min(1)
    .max(50),
});
export type Reservation = z.infer<typeof reservation>;

@Controller()
@ApiBearerAuth()
@ApiTags("Phase 1 inventory")
export class InventoryController {
  constructor(
    @Inject(InventoryService) private readonly inventory: InventoryService,
  ) {}

  @Get("seller/inventory/:id")
  stock(@Req() req: AuthRequest, @Id() id: string) {
    return this.inventory.stock(req, id);
  }

  @Post("buyer/orders")
  @ApiHeader({ name: "Idempotency-Key", required: true })
  @DocumentBody(reservation)
  place(
    @Req() req: AuthRequest,
    @Headers("idempotency-key") key: string,
    @Input(reservation) body: Reservation,
  ) {
    if (
      !z.uuid().safeParse(key).success ||
      new Set(body.lines.map((l) => l.skuId)).size !== body.lines.length
    )
      throw new BadRequestException();
    return this.inventory.reserve(req, key.toLowerCase(), body);
  }

  @Get("buyer/orders/:id")
  read(@Req() req: AuthRequest, @Id() id: string) {
    return this.inventory.order(req, id, false);
  }

  @Post("buyer/orders/:id/cancel")
  cancel(@Req() req: AuthRequest, @Id() id: string) {
    return this.inventory.order(req, id, true);
  }
}
