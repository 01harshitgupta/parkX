import type { ReviewDTO } from '@parkx/shared';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import { invalidateLotCaches } from './cacheService.js';

export async function upsertReview(
  userId: string,
  input: { lotId: string; rating: number; comment: string },
): Promise<ReviewDTO> {
  const lot = await prisma.parkingLot.findUnique({ where: { id: input.lotId } });
  if (!lot) throw AppError.notFound('Parking lot not found');

  const review = await prisma.review.upsert({
    where: { lotId_userId: { lotId: input.lotId, userId } },
    update: { rating: input.rating, comment: input.comment },
    create: {
      lotId: input.lotId,
      userId,
      rating: input.rating,
      comment: input.comment,
    },
    include: { user: { select: { name: true } } },
  });

  const agg = await prisma.review.aggregate({
    where: { lotId: input.lotId },
    _avg: { rating: true },
    _count: { _all: true },
  });

  await prisma.parkingLot.update({
    where: { id: input.lotId },
    data: {
      ratingAvg: Math.round((agg._avg.rating ?? 0) * 10) / 10,
      ratingCount: agg._count._all,
    },
  });

  await invalidateLotCaches(input.lotId);

  return {
    id: review.id,
    lotId: review.lotId,
    userId: review.userId,
    userName: review.user.name,
    rating: review.rating,
    comment: review.comment,
    createdAt: review.createdAt.toISOString(),
  };
}
