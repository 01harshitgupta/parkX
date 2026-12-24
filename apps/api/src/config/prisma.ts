import { PrismaClient } from '@prisma/client';
import { logger } from './logger.js';

export const prisma = new PrismaClient({
  log: [
    { level: 'warn', emit: 'event' },
    { level: 'error', emit: 'event' },
  ],
});

prisma.$on('warn', (e) => logger.warn({ target: e.target }, e.message));
prisma.$on('error', (e) => logger.error({ target: e.target }, e.message));

let postgisAvailable = false;

export async function detectPostgis(): Promise<boolean> {
  try {
    const result = await prisma.$queryRaw<Array<{ exists: boolean }>>`
      SELECT EXISTS (
        SELECT 1
        FROM pg_extension e
        JOIN information_schema.columns c
          ON c.table_name = 'parking_lots' AND c.column_name = 'location_geog'
        WHERE e.extname = 'postgis'
      ) AS exists
    `;
    postgisAvailable = Boolean(result[0]?.exists);
    logger.info({ postgisAvailable }, 'Database geospatial capability detected');
  } catch (err) {
    postgisAvailable = false;
    logger.warn({ err }, 'Could not check PostGIS availability; defaulting to Haversine fallback');
  }
  return postgisAvailable;
}

export function isPostgisEnabled(): boolean {
  return postgisAvailable;
}
