import { Injectable, INestApplication, OnModuleDestroy } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Server } from "socket.io";
import { SessionService } from "../auth/session.service";
import { settings } from "../config";
@Injectable()
export class Live implements OnModuleDestroy {
  private server?: Server;
  private sessions?: SessionService;
  private unsubscribe?: () => void;
  attach(app: INestApplication): void {
    const sessions = app.get(SessionService);
    this.sessions = sessions;
    const origin = settings().WEB_ORIGIN;
    const io = (this.server = new Server(app.getHttpServer(), {
      serveClient: false,
      maxHttpBufferSize: 4096,
      cors: { origin },
      allowRequest: (req, done) =>
        done(null, !req.headers.origin || req.headers.origin === origin),
    }));
    io.use(async (socket, next) => {
      const token: unknown = socket.handshake.auth.token;
      try {
        socket.data.actor = await sessions.authenticateFromSource(
          typeof token === "string" ? "Bearer " + token : undefined,
          socket.request.socket.remoteAddress,
          randomUUID(),
        );
        next();
      } catch {
        next(new Error("Unauthorized"));
      }
    });
    this.unsubscribe = sessions.onRevocation((digest) => {
      for (const socket of io.sockets.sockets.values())
        if (socket.data.actor.digest === digest) socket.disconnect(true);
    });
  }
  // No client-selected rooms or private message content. REST rechecks access.
  async refresh(ids: string[]): Promise<void> {
    if (!this.server || !this.sessions) return;
    for (const socket of this.server.sockets.sockets.values()) {
      if (!ids.includes(socket.data.actor.userId)) continue;
      try {
        await this.sessions.authenticate(
          "Bearer " + socket.handshake.auth.token,
        );
        socket.emit("inbox.changed");
      } catch {
        socket.disconnect(true);
      }
    }
  }
  onModuleDestroy(): void {
    this.unsubscribe?.();
    this.server?.disconnectSockets(true);
    this.server?.engine.close();
  }
}
