import { DocumentQuery } from "../seller/contracts";
import { Controller, Inject, Req, Get, Query, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiParam } from "@nestjs/swagger";
import { z } from "zod";
import { AuthRequest } from "../auth/auth.guard";
import { Id, Input, DocumentBody } from "../seller/contracts";
import { ZodPipe } from "../common/zod.pipe";
import { filters, pack, handover, pickup, event } from "./contracts";
import { OrdersService } from "./orders.service";
@Controller()
@ApiBearerAuth()
@ApiTags("Orders")
export class OrdersController {
  constructor(@Inject(OrdersService) private readonly service: OrdersService) {}
  @Get("seller/orders")
  @DocumentQuery(filters)
  list(
    @Req() req: AuthRequest,
    @Query(new ZodPipe(filters)) body: z.infer<typeof filters>,
  ): ReturnType<OrdersService["list"]> {
    return this.service.list(req, body);
  }
  @Get("seller/orders/:id")
  @ApiParam({ name: "id", format: "uuid" })
  detail(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<OrdersService["detail"]> {
    return this.service.detail(req, id);
  }
  @Post("seller/orders/:id/confirm")
  @ApiParam({ name: "id", format: "uuid" })
  confirm(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<OrdersService["transition"]> {
    return this.service.transition(req, id, "confirmed");
  }
  @Post("seller/orders/:id/prepare")
  @ApiParam({ name: "id", format: "uuid" })
  prepare(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<OrdersService["transition"]> {
    return this.service.transition(req, id, "preparing");
  }
  @Post("seller/orders/:id/complete")
  @ApiParam({ name: "id", format: "uuid" })
  complete(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<OrdersService["transition"]> {
    return this.service.transition(req, id, "completed");
  }
  @Post("seller/orders/:id/shipments")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(pack)
  pack(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(pack) body: z.infer<typeof pack>,
  ): ReturnType<OrdersService["pack"]> {
    return this.service.pack(req, id, body);
  }
  @Get("seller/orders/:id/shipments")
  @ApiParam({ name: "id", format: "uuid" })
  shipments(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<OrdersService["shipments"]> {
    return this.service.shipments(req, id);
  }
  @Post("seller/shipments/:id/handover")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(handover)
  handover(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(handover) body: z.infer<typeof handover>,
  ): ReturnType<OrdersService["handover"]> {
    return this.service.handover(req, id, body);
  }
  @Get("seller/shipments/:id/pickup")
  @ApiParam({ name: "id", format: "uuid" })
  options(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): Promise<Record<string, unknown>> {
    return this.service.options(req, id);
  }
  @Post("seller/shipments/:id/pickup")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(pickup)
  pickup(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(pickup) body: z.infer<typeof pickup>,
  ): ReturnType<OrdersService["pickup"]> {
    return this.service.pickup(req, id, body.slot);
  }
  @Get("seller/shipments/:id/events")
  @ApiParam({ name: "id", format: "uuid" })
  events(
    @Req() req: AuthRequest,
    @Id() id: string,
  ): ReturnType<OrdersService["events"]> {
    return this.service.events(req, id);
  }
  @Post("local/carrier/:id/events")
  @ApiParam({ name: "id", format: "uuid" })
  @DocumentBody(event)
  receive(
    @Req() req: AuthRequest,
    @Id() id: string,
    @Input(event) body: z.infer<typeof event>,
  ): ReturnType<OrdersService["receive"]> {
    return this.service.receive(req, id, body);
  }
}
