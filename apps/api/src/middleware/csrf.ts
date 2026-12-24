import type { NextFunction, Request, Response } from 'express';
import { corsOrigins, env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

/**
 * Origin/Referer CSRF defense for cookie-authenticated state-changing requests.
 * Requests authenticated purely via Authorization Bearer header are inherently CSRF-safe.
 */
export function csrfOriginGuard(req: Request, _res: Response, next: NextFunction) {
  if (!env.CSRF_ENABLED || env.NODE_ENV === 'test') return next();
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
  if (safeMethods.includes(req.method)) return next();

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) return next();

  const hasAuthCookie = Boolean(req.cookies?.parkx_refresh || req.cookies?.parkx_access);
  if (!hasAuthCookie) return next();

  const origin = req.headers.origin;
  if (origin && !corsOrigins.includes(origin)) {
    return next(AppError.forbidden('Cross-origin request blocked by CSRF protection'));
  }

  return next();
}
