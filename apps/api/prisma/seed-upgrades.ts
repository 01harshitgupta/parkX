import 'dotenv/config';
import { PrismaClient, DiscountType } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding ParkX upgrade data (coupons + multi-tenant OWNER account)...');

  // 1. Seed promo coupons
  const coupons = [
    {
      code: 'FIRST50',
      description: 'Flat ₹50 off your parking reservation',
      discountType: DiscountType.FLAT,
      discountValue: 50,
      maxDiscount: 50,
      minAmount: 60,
      usageLimit: 1000,
      expiresAt: new Date(Date.now() + 180 * 86_400_000),
    },
    {
      code: 'PARK20',
      description: '20% off up to ₹60 on any booking',
      discountType: DiscountType.PERCENT,
      discountValue: 20,
      maxDiscount: 60,
      minAmount: 50,
      usageLimit: 2000,
      expiresAt: new Date(Date.now() + 180 * 86_400_000),
    },
    {
      code: 'EV15',
      description: '15% green mobility saver (up to ₹80)',
      discountType: DiscountType.PERCENT,
      discountValue: 15,
      maxDiscount: 80,
      minAmount: 40,
      usageLimit: 1500,
      expiresAt: new Date(Date.now() + 180 * 86_400_000),
    },
  ];

  for (const c of coupons) {
    await prisma.coupon.upsert({
      where: { code: c.code },
      update: {},
      create: c,
    });
  }

  // 2. Seed demo multi-tenant OWNER account and assign 12 lots across Jaipur & Bengaluru
  const ownerHash = await bcrypt.hash('Owner@1234', 12);
  const owner = await prisma.user.upsert({
    where: { email: 'owner@parkx.in' },
    update: {},
    create: {
      name: 'Vikram Rathore (Lot Owner)',
      email: 'owner@parkx.in',
      passwordHash: ownerHash,
      role: 'OWNER',
      phone: '+91 98290 88990',
      vehiclePlate: 'RJ14 OW 7777',
      vehicleType: 'SUV',
    },
  });

  const sampleLots = await prisma.parkingLot.findMany({
    where: { ownerId: null, city: { in: ['Jaipur', 'Bengaluru'] } },
    take: 12,
    orderBy: { name: 'asc' },
  });

  if (sampleLots.length > 0) {
    await prisma.parkingLot.updateMany({
      where: { id: { in: sampleLots.map((l) => l.id) } },
      data: { ownerId: owner.id },
    });
  }

  const assignedCount = await prisma.parkingLot.count({ where: { ownerId: owner.id } });
  console.log(`Coupons ready: ${coupons.map((c) => c.code).join(', ')}`);
  console.log(`Demo Owner ready: owner@parkx.in / Owner@1234 (${assignedCount} assigned lots)`);
}

main()
  .catch((err) => {
    console.error('Upgrade seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
