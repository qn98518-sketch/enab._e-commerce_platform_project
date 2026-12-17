import {
  Inject,
  Injectable,
  CanActivate,
  ExecutionContext,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Request } from "express";
import { Actor, SessionService } from "./session.service";
export type AuthRequest = Request & { actor: Actor; requestId: string };
export const Public = () => SetMetadata("public", true);
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(SessionService) private readonly sessions: SessionService,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.get<boolean>("public", context.getHandler()))
      return true;
    const req = context.switchToHttp().getRequest<AuthRequest>();
    req.actor = await this.sessions.authenticateFromSource(
      req.headers.authorization,
      req.socket.remoteAddress,
      req.requestId,
    );
    return true;
  }
}
