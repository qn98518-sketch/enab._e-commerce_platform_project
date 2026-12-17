import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { z } from "zod";
export interface Carrier {
  tracking(line: string): string;
  pickup(): boolean;
}
@Injectable()
export class LocalCarrier implements Carrier {
  tracking(line: string): string {
    if (process.env.MOCK_CARRIER_DOWN === "true")
      throw new ServiceUnavailableException();
    return "LOCAL-" + line;
  }
  pickup(): boolean {
    return process.env.MOCK_PICKUP === "true";
  }
}
export const eventType = z.enum([
  "in_transit",
  "delivered",
  "failed",
  "returned",
]);
export type EventType = z.infer<typeof eventType>;
export function allows(previous: string, next: EventType): boolean {
  switch (previous) {
    case "handed_over":
      return next === "in_transit";
    case "in_transit":
      return next === "delivered" || next === "failed";
    case "failed":
      return next === "in_transit" || next === "returned";
    default:
      return false;
  }
}
