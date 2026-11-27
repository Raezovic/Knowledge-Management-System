import type { CookieOptions, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { JwtAccessPayload, UserRole } from '../types/auth.js';

export const AUTH_COOKIE_NAME = 'kms_access_token';
const JWT_ISSUER = 'ai-business-kms';
const JWT_AUDIENCE = 'ai-business-kms-client';
const ACCESS_TOKEN_TTL_SECONDS = 2 * 60 * 60; // 2 hours

/**
 * Signs a short-lived JWT binding the user ID (`sub`), tenant (`orgId`), and RBAC `role`.
 * Explicitly locks the signing algorithm to `HS256` to prevent algorithm-confusion attacks.
 */
export function signAccessToken(payload: {
  userId: string;
  organizationId: string;
  role: UserRole;
}): string {
  const tokenPayload: JwtAccessPayload = {
    sub: payload.userId,
    orgId: payload.organizationId,
    role: payload.role,
  };

  return jwt.sign(tokenPayload, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
}

/**
 * Verifies a JWT strictly enforcing the `HS256` algorithm, issuer, and audience.
 */
export function verifyAccessToken(token: string): JwtAccessPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  if (typeof decoded === 'string' || !decoded.sub || !decoded.orgId || !decoded.role) {
    throw new Error('Malformed JWT payload');
  }

  return decoded as JwtAccessPayload;
}

/**
 * Hardened Cookie Attributes (OWASP ASVS V3.4):
 * - `httpOnly: true`: Prevents XSS payloads from reading `document.cookie`.
 * - `secure: true` in production: Ensures cookies only travel over HTTPS.
 * - `sameSite: 'strict'`: Blocks Cross-Site Request Forgery (CSRF) from third-party sites.
 */
export function getAuthCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  };
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
  });
}
