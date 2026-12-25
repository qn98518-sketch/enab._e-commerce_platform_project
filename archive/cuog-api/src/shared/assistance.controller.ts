import { Controller, Delete, Get, Inject, Post, Req } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiTags,
  ApiConflictResponse,
  ApiOperation,
} from "@nestjs/swagger";
import { AuthRequest } from "../auth/auth.guard";
import {
  DocumentBody,
  DocumentQuery,
  Id,
  Input,
  page,
  Paging,
  Page,
} from "../seller/contracts";
import {
  AssistanceService,
  offer,
  booking,
  Offer,
  Booking,
} from "./assistance.service";

@ApiBearerAuth()
@ApiTags("SEL-09.03 • Partner assistance")
@Controller()
export class AssistanceController {
  constructor(
    @Inject(AssistanceService) private readonly assistance: AssistanceService,
  ) {}

  @Post("local/operations/assistance/slots")
  @ApiOperation({
    summary: "Publish a partner slot for local testing as operations",
  })
  @DocumentBody(offer)
  publish(@Req() req: AuthRequest, @Input(offer) body: Offer) {
    return this.assistance.publish(req, body);
  }

  @Get("seller/assistance/slots")
  @ApiOperation({
    summary:
      "Check upcoming listing and packing fees, times and remaining places",
  })
  @DocumentQuery(page)
  slots(@Req() req: AuthRequest, @Paging() query: Page) {
    return this.assistance.slots(req, query);
  }

  @Post("seller/assistance/requests")
  @ApiOperation({ summary: "Reserve one place at the displayed VND fee" })
  @ApiConflictResponse({
    description:
      "See error.fields for unavailable capacity, fee mismatch or duplicate requests",
  })
  @DocumentBody(booking)
  reserve(@Req() req: AuthRequest, @Input(booking) body: Booking) {
    return this.assistance.reserve(req, body);
  }

  @Get("seller/assistance/requests")
  @DocumentQuery(page)
  history(@Req() req: AuthRequest, @Paging() query: Page) {
    return this.assistance.history(req, query);
  }

  @Delete("seller/assistance/requests/:id")
  @ApiOperation({
    summary: "Cancel a future reservation and release its place",
  })
  cancel(@Req() req: AuthRequest, @Id() id: string) {
    return this.assistance.cancel(req, id);
  }
}
