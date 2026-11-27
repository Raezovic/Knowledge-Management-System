import { and, eq } from 'drizzle-orm';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../db/index.js';
import { users } from '../db/schema.js';
import type { UserRole } from '../types/auth.js';
import { AUTH_COOKIE_NAME, clearAuthCookie, verifyAccessToken } from '../utils/jwt.js';

/**
 * Extracts the JWT from the hardened `HttpOnly` cookie first, with fallback to
 * a strict `Authorization: Bearer <token>` header for API clients / CLI scripts.
 */
function extractTokenFromRequest(req: Request): string | null {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    return bearerToken.length > 0 ? bearerToken : null;
  }

  return null;
}

/**
 * Core Authentication & Multi-Tenant Context Middleware.
 * 1. Verifies the cryptographic JWT signature, expiration, issuer, and audience.
 * 2. Performs a fast indexed primary-key lookup scoped by `(user.id, user.organizationId)`
 *    to verify the account is still active (`is_active = true`) and pull current role state.
 * 3. Attaches `req.user` containing the verified `organizationId`.
 */
export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractTokenFromRequest(req);

  if (!token) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentication required. Please sign in.',
    });
    return;
  }

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    clearAuthCookie(res);
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid or expired authentication session. Please sign in again.',
    });
    return;
  }

  try {
    const [activeUser] = await db
      .select({
        id: users.id,
        organizationId: users.organizationId,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
      })
      .from(users)
      .where(and(eq(users.id, payload.sub), eq(users.organizationId, payload.orgId)))
      .limit(1);

    if (!activeUser || !activeUser.isActive) {
      clearAuthCookie(res);
      res.status(401).json({
        error: 'Unauthorized',
        message: 'User account is inactive or no longer exists.',
      });
      return;
    }

    req.user = {
      id: activeUser.id,
      organizationId: activeUser.organizationId,
      email: activeUser.email,
      fullName: activeUser.fullName,
      role: activeUser.role,
    };

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Role-Based Access Control (RBAC) authorization guard.
 * Usage: `router.post('/admin-action', requireAuth, requireRole(['OWNER', 'MANAGER']), handler)`
 */
export function requireRole(allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required.',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: 'Forbidden',
        message: `Insufficient permissions. Required role: ${allowedRoles.join(' or ')}.`,
      });
      return;
    }

    next();
  };
}
