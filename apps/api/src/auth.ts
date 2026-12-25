import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import type { Pool } from "pg";
import { createAuthGuard, type AuthRequest } from "./auth-context";
export function authController(pool: Pool) {
  @Controller("auth")
  @UseGuards(createAuthGuard(pool))
  class AuthController {
    @Get("me") async me(@Req() request: AuthRequest) {
      const { id, email, displayName, preferences, expiresAt } = request.auth;
      const shops = await pool.query(
        "SELECT id,name FROM enab.shop WHERE owner_id=$1 AND status='active'",
        [id],
      );
      return {
        id,
        email,
        displayName,
        avatarUrl: request.auth.avatarUrl ?? null,
        preferences,
        expiresAt,
        shops: shops.rows,
      };
    }
  }
  return AuthController;
}
