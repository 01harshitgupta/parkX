import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(AppError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err, path: req.originalUrl }, err.message);
    }
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: err.flatten().fieldErrors,
      },
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        success: false,
        error: { code: 'UNIQUE_VIOLATION', message: 'A record with this unique value already exists.' },
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Requested record was not found.' },
      });
      return;
    }
  }

  // PostgreSQL exclusion constraint violation (23P01)
  const pgCode = (err as { code?: string; meta?: { code?: string } })?.code ??
    (err as { meta?: { code?: string } })?.meta?.code;
  const errMsg = err instanceof Error ? err.message : '';
  if (pgCode === '23P01' || errMsg.includes('bookings_no_overlapping_active_slot') || errMsg.includes('23P01')) {
    res.status(409).json({
      success: false,
      error: {
        code: 'SLOT_ALREADY_BOOKED',
        message: 'This slot is already reserved for the selected time window. Please choose another slot or time.',
      },
    });
    return;
  }

  logger.error({ err, method: req.method, path: req.originalUrl }, 'Unhandled server error');
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: env.NODE_ENV === 'production' ? 'An unexpected error occurred' : (errMsg || 'Internal server error'),
    },
  });
}
