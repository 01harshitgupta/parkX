import type { CookieOptions, Request, Response } from 'express';
import { env } from '../config/env.js';
import * as authService from '../services/authService.js';
import { AppError } from '../utils/AppError.js';

const baseCookieOpts: CookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: env.COOKIE_SAME_SITE,
  path: '/',
};

function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  res.cookie('parkx_access', accessToken, {
    ...baseCookieOpts,
    maxAge: 15 * 60 * 1000,
  });
  res.cookie('parkx_refresh', refreshToken, {
    ...baseCookieOpts,
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });
  // Non-sensitive session hint cookie so the frontend skips /auth/refresh for guests (zero 401 noise)
  res.cookie('parkx_has_session', '1', {
    ...baseCookieOpts,
    httpOnly: false,
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res: Response) {
  res.clearCookie('parkx_access', baseCookieOpts);
  res.clearCookie('parkx_refresh', baseCookieOpts);
  res.clearCookie('parkx_has_session', { ...baseCookieOpts, httpOnly: false });
}

export async function register(req: Request, res: Response) {
  const result = await authService.registerUser(req.body, {
    userAgent: req.headers['user-agent'],
    ipAddress: req.ip,
  });
  setAuthCookies(res, result.accessToken, result.refreshToken);
  res.status(201).json({
    success: true,
    data: {
      user: result.user,
      accessToken: result.accessToken,
    },
  });
}

export async function login(req: Request, res: Response) {
  const result = await authService.loginUser(req.body, {
    userAgent: req.headers['user-agent'],
    ipAddress: req.ip,
  });
  setAuthCookies(res, result.accessToken, result.refreshToken);
  res.json({
    success: true,
    data: {
      user: result.user,
      accessToken: result.accessToken,
    },
  });
}

export async function refresh(req: Request, res: Response) {
  const rawToken = req.cookies?.parkx_refresh ?? req.body?.refreshToken;
  if (!rawToken || typeof rawToken !== 'string') {
    throw AppError.unauthorized('Refresh token missing');
  }
  try {
    const result = await authService.rotateRefreshToken(rawToken, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setAuthCookies(res, result.accessToken, result.refreshToken);
    res.json({
      success: true,
      data: {
        user: result.user,
        accessToken: result.accessToken,
      },
    });
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
}

export async function logout(req: Request, res: Response) {
  const rawToken = req.cookies?.parkx_refresh;
  await authService.logoutUser(rawToken, req.user?.id);
  clearAuthCookies(res);
  res.json({ success: true, data: { message: 'Logged out successfully' } });
}

export async function me(req: Request, res: Response) {
  const user = await authService.getUserProfile(req.user!.id);
  res.json({ success: true, data: { user } });
}

export async function updateProfile(req: Request, res: Response) {
  const user = await authService.updateUserProfile(req.user!.id, req.body);
  res.json({ success: true, data: { user } });
}

export async function forgotPassword(req: Request, res: Response) {
  const result = await authService.requestPasswordReset(req.body.email);
  res.json({ success: true, data: result });
}

export async function resetPassword(req: Request, res: Response) {
  const result = await authService.resetPassword(req.body.token, req.body.password);
  clearAuthCookies(res);
  res.json({ success: true, data: result });
}
