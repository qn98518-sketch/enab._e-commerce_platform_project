import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";

export type DemoRole = "buyer" | "seller" | "reviewer" | "policy-owner";
export interface DemoActor { id: string; role: DemoRole }

// This deliberately cannot act as a production identity provider.
export function actor(req: Request, roles?: DemoRole[]): DemoActor {
  if (process.env.NODE_ENV !== "development" || process.env.ENAB_DEMO_MODE !== "1")
    throw new UnauthorizedException();
  const role = req.header("x-demo-role");
  if (role !== "buyer" && role !== "seller" && role !== "reviewer" && role !== "policy-owner")
    throw new UnauthorizedException("Select a development test identity");
  if (roles && !roles.includes(role)) throw new ForbiddenException();
  return { id: `demo-${role}`, role };
}
