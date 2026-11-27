export type UserRole = 'OWNER' | 'MANAGER' | 'MEMBER';

/**
 * Verified tenant & user identity attached to `req.user` after cryptographic
 * JWT verification and active database user/org status validation.
 *
 * SECURITY INVARIANT:
 * Every downstream controller and SQL query MUST read `req.user.organizationId`
 * from this verified context—never from request bodies, URL params, or query strings.
 */
export interface AuthenticatedUser {
  id: string;
  organizationId: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface JwtAccessPayload {
  sub: string; // user.id (UUID)
  orgId: string; // user.organizationId (UUID)
  role: UserRole;
  iat?: number;
  exp?: number;
  iss?: string;
  aud?: string;
}

// Augment Express Request type globally so `req.user` is strongly typed everywhere
declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}
