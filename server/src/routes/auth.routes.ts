import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { db } from '../db/index.js';
import { organizations, users } from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { clearAuthCookie, setAuthCookie, signAccessToken } from '../utils/jwt.js';
import {
  getDummyPasswordHash,
  hashPassword,
  verifyPassword,
} from '../utils/password.js';

export const authRouter = Router();

// ============================================================================
// 1. Brute-Force Rate Limiters for Authentication Endpoints
// ============================================================================
/**
 * Stricter rate limits on `/api/auth/login` and `/api/auth/register`
 * to defend against credential stuffing and brute-force password guessing.
 */
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10, // Max 10 failed login attempts per IP per 15-minute window
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'TooManyLoginAttempts',
    message: 'Too many failed login attempts. Please wait 15 minutes before trying again.',
  },
});

const registerRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'TooManyRegistrations',
    message: 'Registration rate limit reached. Please try again later.',
  },
});

// ============================================================================
// 2. Strict Zod Validation Schemas
// ============================================================================
const registerSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Please provide a valid email address')
      .max(255),
    password: z
      .string()
      .min(10, 'Password must be at least 10 characters long')
      .max(128, 'Password cannot exceed 128 characters')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(120, 'Full name cannot exceed 120 characters'),
    organizationName: z
      .string()
      .trim()
      .min(2, 'Organization name must be at least 2 characters')
      .max(120, 'Organization name cannot exceed 120 characters')
      .optional(),
  })
  .strict();

const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Invalid email format').max(255),
    password: z.string().min(1, 'Password is required').max(128),
  })
  .strict();

function slugifyOrgName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'workspace'}-${suffix}`;
}

// ============================================================================
// 3. POST /api/auth/register
// ============================================================================
/**
 * Dual-Edition Provisioning Behavior:
 * - In `EDITION=oss` (Self-Hosted Single-Org Quickstart):
 *   If no organization exists yet, creates the primary organization and makes the
 *   first user `OWNER`. Subsequent registrations in OSS mode join the default
 *   organization as `MEMBER` (or create a new workspace if none exists).
 * - In `EDITION=commercial` (Multi-Tenant SaaS):
 *   Every self-service signup provisions an isolated tenant `organization` inside a
 *   single ACID database transaction and assigns the founding user as `OWNER`.
 */
authRouter.post(
  '/register',
  registerRateLimiter,
  validateRequest({ body: registerSchema }),
  async (req: Request, res: Response) => {
    const { email, password, fullName, organizationName } = req.body as z.infer<
      typeof registerSchema
    >;

    // Check if email is already registered
    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existingUser) {
      res.status(409).json({
        error: 'EmailAlreadyExists',
        message: 'An account with this email address already exists.',
      });
      return;
    }

    const passwordHash = await hashPassword(password);

    const result = await db.transaction(async (tx) => {
      if (env.EDITION === 'oss') {
        const [defaultOrg] = await tx.select().from(organizations).limit(1);

        if (defaultOrg) {
          const [createdUser] = await tx
            .insert(users)
            .values({
              organizationId: defaultOrg.id,
              email,
              passwordHash,
              fullName,
              role: 'MEMBER',
              lastLoginAt: new Date(),
            })
            .returning();

          return { organization: defaultOrg, user: createdUser! };
        }
      }

      // Either Commercial Edition or first user in OSS Edition: create new Organization + OWNER user
      const orgTitle = organizationName || `${fullName}'s Organization`;
      const orgSlug =
        env.EDITION === 'oss' ? 'default-workspace' : slugifyOrgName(orgTitle);

      const [newOrg] = await tx
        .insert(organizations)
        .values({
          name: orgTitle,
          slug: orgSlug,
          plan: env.EDITION === 'oss' ? 'oss' : 'starter',
        })
        .returning();

      const [createdUser] = await tx
        .insert(users)
        .values({
          organizationId: newOrg!.id,
          email,
          passwordHash,
          fullName,
          role: 'OWNER',
          lastLoginAt: new Date(),
        })
        .returning();

      return { organization: newOrg!, user: createdUser! };
    });

    const accessToken = signAccessToken({
      userId: result.user.id,
      organizationId: result.organization.id,
      role: result.user.role,
    });

    setAuthCookie(res, accessToken);

    res.status(201).json({
      message: 'Account registered successfully',
      accessToken,
      user: {
        id: result.user.id,
        email: result.user.email,
        fullName: result.user.fullName,
        role: result.user.role,
        organizationId: result.organization.id,
      },
      organization: {
        id: result.organization.id,
        name: result.organization.name,
        slug: result.organization.slug,
        plan: result.organization.plan,
      },
    });
  }
);

// ============================================================================
// 4. POST /api/auth/login
// ============================================================================
authRouter.post(
  '/login',
  loginRateLimiter,
  validateRequest({ body: loginSchema }),
  async (req: Request, res: Response) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;

    const [userRow] = await db
      .select({
        user: users,
        organization: organizations,
      })
      .from(users)
      .innerJoin(organizations, eq(users.organizationId, organizations.id))
      .where(eq(users.email, email))
      .limit(1);

    if (!userRow) {
      // Constant-time anti-enumeration: still execute an Argon2id verify against a dummy hash
      const dummyHash = await getDummyPasswordHash();
      await verifyPassword(dummyHash, password);

      res.status(401).json({
        error: 'InvalidCredentials',
        message: 'Invalid email or password.',
      });
      return;
    }

    const { user, organization } = userRow;

    if (!user.isActive) {
      res.status(403).json({
        error: 'AccountDisabled',
        message: 'This user account has been deactivated.',
      });
      return;
    }

    const isPasswordValid = await verifyPassword(user.passwordHash, password);
    if (!isPasswordValid) {
      res.status(401).json({
        error: 'InvalidCredentials',
        message: 'Invalid email or password.',
      });
      return;
    }

    // Record login timestamp
    await db
      .update(users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, user.id));

    const accessToken = signAccessToken({
      userId: user.id,
      organizationId: organization.id,
      role: user.role,
    });

    setAuthCookie(res, accessToken);

    res.status(200).json({
      message: 'Signed in successfully',
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        organizationId: organization.id,
      },
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        plan: organization.plan,
      },
    });
  }
);

// ============================================================================
// 5. GET /api/auth/me (Protected Route — Verifies Session & Tenant Context)
// ============================================================================
authRouter.get('/me', requireAuth, async (req: Request, res: Response) => {
  const currentUser = req.user!;

  const [organization] = await db
    .select({
      id: organizations.id,
      name: organizations.name,
      slug: organizations.slug,
      plan: organizations.plan,
      monthlyTokenQuota: organizations.monthlyTokenQuota,
      tokensUsedThisMonth: organizations.tokensUsedThisMonth,
    })
    .from(organizations)
    .where(eq(organizations.id, currentUser.organizationId))
    .limit(1);

  res.status(200).json({
    user: currentUser,
    organization: organization ?? null,
  });
});

// ============================================================================
// 6. POST /api/auth/logout
// ============================================================================
authRouter.post('/logout', (_req: Request, res: Response) => {
  clearAuthCookie(res);
  res.status(200).json({
    message: 'Signed out successfully',
  });
});
