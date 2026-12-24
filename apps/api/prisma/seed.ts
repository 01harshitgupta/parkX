import 'dotenv/config';
import { PrismaClient, SlotStatus, SlotType, VehicleType, BookingStatus, PaymentStatus, NotificationType } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';

const prisma = new PrismaClient();

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

const JAIPUR_AREAS = [
  { name: 'MI Road', lat: 26.9154, lng: 75.8189 },
  { name: 'C-Scheme', lat: 26.9065, lng: 75.7985 },
  { name: 'Malviya Nagar', lat: 26.8549, lng: 75.8243 },
  { name: 'Vaishali Nagar', lat: 26.9116, lng: 75.7445 },
  { name: 'Raja Park', lat: 26.8938, lng: 75.8299 },
  { name: 'Mansarovar', lat: 26.8529, lng: 75.7682 },
  { name: 'Bani Park', lat: 26.9296, lng: 75.7907 },
  { name: 'Sindhi Camp', lat: 26.9221, lng: 75.8007 },
  { name: 'Pink City', lat: 26.9239, lng: 75.8267 },
  { name: 'Tonk Road', lat: 26.8467, lng: 75.8056 },
  { name: 'Jagatpura', lat: 26.8178, lng: 75.8622 },
  { name: 'Civil Lines', lat: 26.9044, lng: 75.7764 },
  { name: 'JLN Marg', lat: 26.8725, lng: 75.8141 },
  { name: 'Gopalpura', lat: 26.8669, lng: 75.7897 },
  { name: 'Ajmer Road', lat: 26.8919, lng: 75.7518 },
  { name: 'Amer Road', lat: 26.9522, lng: 75.8445 },
];

const LOT_DEFINITIONS = [
  { name: 'World Trade Park Multi-Level Hub', area: 'Malviya Nagar', address: 'JLN Marg, D-Block, Malviya Nagar, Jaipur', lat: 26.8522, lng: 75.8051, rate: 50, slots: 18, facs: ['CCTV', 'EV Charging', 'Covered', '24/7 Security', 'FASTag Entry', 'Wheelchair Accessible'] },
  { name: 'Gaurav Tower Smart Deck', area: 'Malviya Nagar', address: 'GT Central Road, Malviya Nagar, Jaipur', lat: 26.8535, lng: 75.8075, rate: 45, slots: 16, facs: ['CCTV', 'Covered', 'Valet', 'Lighting', '24/7 Security'] },
  { name: 'MI Road Heritage Plaza Parking', area: 'MI Road', address: 'Near Panch Batti, Mirza Ismail Road, Jaipur', lat: 26.9162, lng: 75.8156, rate: 60, slots: 14, facs: ['CCTV', '24/7 Security', 'Valet', 'Lighting'] },
  { name: 'Panch Batti Underground Garage', area: 'MI Road', address: 'Panch Batti Circle, MI Road, Jaipur', lat: 26.9148, lng: 75.8181, rate: 55, slots: 16, facs: ['Covered', 'CCTV', 'EV Charging', '24/7 Security', 'Restroom'] },
  { name: 'C-Scheme Ashok Nagar Lot', area: 'C-Scheme', address: 'Subhash Marg, Ashok Nagar, C-Scheme, Jaipur', lat: 26.9061, lng: 75.7994, rate: 50, slots: 14, facs: ['CCTV', 'Covered', 'EV Charging', 'Lighting', 'FASTag Entry'] },
  { name: 'Ahinsa Circle Executive Park', area: 'C-Scheme', address: 'Ahinsa Circle, C-Scheme, Jaipur', lat: 26.9102, lng: 75.8012, rate: 55, slots: 12, facs: ['Valet', 'CCTV', '24/7 Security', 'Covered', 'Car Wash'] },
  { name: 'Statue Circle Civic Lot', area: 'C-Scheme', address: 'Bhagwan Das Road, C-Scheme, Jaipur', lat: 26.9056, lng: 75.8065, rate: 35, slots: 16, facs: ['Lighting', '24/7 Security', 'Bike Rack', 'CCTV'] },
  { name: 'Hawa Mahal Tourist Gate Parking', area: 'Pink City', address: 'Badi Chaupar, Sireh Deori Bazaar, Jaipur', lat: 26.9239, lng: 75.8267, rate: 40, slots: 18, facs: ['CCTV', '24/7 Security', 'Restroom', 'Lighting', 'Wheelchair Accessible'] },
  { name: 'Johari Bazaar Smart Bay', area: 'Pink City', address: 'Haldiyon Ka Rasta, Johari Bazaar, Jaipur', lat: 26.9195, lng: 75.8263, rate: 45, slots: 12, facs: ['CCTV', 'Bike Rack', 'Lighting'] },
  { name: 'Bapu Bazaar Heritage Lot', area: 'Pink City', address: 'Near Sanganeri Gate, Bapu Bazaar, Jaipur', lat: 26.9182, lng: 75.8221, rate: 35, slots: 14, facs: ['CCTV', '24/7 Security', 'Bike Rack', 'Lighting'] },
  { name: 'City Palace Gate North Parking', area: 'Pink City', address: 'Tripolia Bazaar Road, Pink City, Jaipur', lat: 26.9258, lng: 75.8237, rate: 50, slots: 16, facs: ['CCTV', 'Restroom', '24/7 Security', 'Wheelchair Accessible', 'Lighting'] },
  { name: 'Albert Hall Museum Courtyard Lot', area: 'Pink City', address: 'Ram Niwas Garden, JLN Marg, Jaipur', lat: 26.9116, lng: 75.8195, rate: 30, slots: 20, facs: ['Lighting', '24/7 Security', 'Restroom', 'Bike Rack'] },
  { name: 'Sindhi Camp Metro Park & Ride', area: 'Sindhi Camp', address: 'Station Road, Sindhi Camp, Jaipur', lat: 26.9225, lng: 75.8002, rate: 25, slots: 20, facs: ['CCTV', 'Covered', '24/7 Security', 'FASTag Entry', 'Bike Rack'] },
  { name: 'Jaipur Junction Railway Plaza', area: 'Sindhi Camp', address: 'Hasanpura Road, Railway Station, Jaipur', lat: 26.9196, lng: 75.7878, rate: 30, slots: 20, facs: ['CCTV', '24/7 Security', 'Lighting', 'Restroom', 'FASTag Entry'] },
  { name: 'Jaipur International Airport T2 Deck', area: 'Tonk Road', address: 'Sanganer Airport Approach, Tonk Road, Jaipur', lat: 26.8242, lng: 75.8122, rate: 75, slots: 20, facs: ['Covered', 'CCTV', 'EV Charging', '24/7 Security', 'FASTag Entry', 'Wheelchair Accessible', 'Restroom'] },
  { name: 'Vaishali Nagar Amrapali Circle Lot', area: 'Vaishali Nagar', address: 'Amrapali Marg, Vaishali Nagar, Jaipur', lat: 26.9118, lng: 75.7441, rate: 35, slots: 14, facs: ['CCTV', 'EV Charging', 'Lighting', 'Bike Rack'] },
  { name: 'Nursery Circle Plaza Parking', area: 'Vaishali Nagar', address: 'Nursery Circle, Vaishali Nagar, Jaipur', lat: 26.9145, lng: 75.7368, rate: 30, slots: 12, facs: ['CCTV', 'Lighting', '24/7 Security', 'Car Wash'] },
  { name: 'National Handloom Vaishali Deck', area: 'Vaishali Nagar', address: 'Chitrakoot Marg, Vaishali Nagar, Jaipur', lat: 26.9041, lng: 75.7412, rate: 35, slots: 14, facs: ['Covered', 'CCTV', 'Lighting', 'Bike Rack'] },
  { name: 'Akshardham Temple Visitor Parking', area: 'Vaishali Nagar', address: 'Chitrakoot Sector 7, Vaishali Nagar, Jaipur', lat: 26.8998, lng: 75.7469, rate: 20, slots: 16, facs: ['Lighting', 'Restroom', 'Bike Rack', 'Wheelchair Accessible'] },
  { name: 'Raja Park Panchwati Circle Lot', area: 'Raja Park', address: 'Panchwati Circle, Raja Park, Jaipur', lat: 26.8943, lng: 75.8304, rate: 35, slots: 14, facs: ['CCTV', 'Lighting', '24/7 Security', 'Bike Rack'] },
  { name: 'Fashion Street Raja Park Bay', area: 'Raja Park', address: 'Lane 4, Govind Marg, Raja Park, Jaipur', lat: 26.8962, lng: 75.8261, rate: 40, slots: 12, facs: ['CCTV', 'Valet', 'Lighting'] },
  { name: 'Pink Square Mall Underground', area: 'Raja Park', address: 'Govind Marg, Adarsh Nagar, Jaipur', lat: 26.9001, lng: 75.8286, rate: 45, slots: 18, facs: ['Covered', 'CCTV', 'EV Charging', '24/7 Security', 'Restroom', 'Wheelchair Accessible'] },
  { name: 'Mansarovar Metro Station Hub', area: 'Mansarovar', address: 'New Sanganer Road, Mansarovar, Jaipur', lat: 26.8794, lng: 75.7495, rate: 20, slots: 20, facs: ['CCTV', '24/7 Security', 'Bike Rack', 'Lighting', 'FASTag Entry'] },
  { name: 'Shipra Path Smart Lot', area: 'Mansarovar', address: 'Shipra Path, Mansarovar Sector 12, Jaipur', lat: 26.8543, lng: 75.7712, rate: 25, slots: 12, facs: ['CCTV', 'Lighting', 'EV Charging'] },
  { name: 'Madhyam Marg Central Parking', area: 'Mansarovar', address: 'VT Road Crossing, Madhyam Marg, Jaipur', lat: 26.8501, lng: 75.7644, rate: 25, slots: 14, facs: ['CCTV', 'Lighting', 'Bike Rack', '24/7 Security'] },
  { name: 'City Park Mansarovar East Gate', area: 'Mansarovar', address: 'City Park Boulevard, Mansarovar, Jaipur', lat: 26.8588, lng: 75.7609, rate: 20, slots: 16, facs: ['Lighting', 'Restroom', 'Wheelchair Accessible', 'Bike Rack'] },
  { name: 'Bani Park Collectorate Plaza', area: 'Bani Park', address: 'Collectorate Circle, Bani Park, Jaipur', lat: 26.9296, lng: 75.7918, rate: 35, slots: 14, facs: ['CCTV', '24/7 Security', 'Lighting', 'Wheelchair Accessible'] },
  { name: 'Crystal Mall Bani Park Garage', area: 'Bani Park', address: 'Sawai Jai Singh Hwy, Bani Park, Jaipur', lat: 26.9329, lng: 75.7955, rate: 40, slots: 16, facs: ['Covered', 'CCTV', 'EV Charging', 'Restroom', '24/7 Security'] },
  { name: 'Khasa Kothi Circle Executive Lot', area: 'Bani Park', address: 'Khasa Kothi Crossing, Bani Park, Jaipur', lat: 26.9209, lng: 75.7942, rate: 40, slots: 12, facs: ['CCTV', 'Valet', '24/7 Security', 'Covered'] },
  { name: 'Gopalpura Bypass Coaching Hub Lot', area: 'Gopalpura', address: 'Gopalpura Flyover East, Tonk Road, Jaipur', lat: 26.8669, lng: 75.7924, rate: 25, slots: 16, facs: ['CCTV', 'Bike Rack', 'Lighting', '24/7 Security'] },
  { name: 'Riddhi Siddhi Circle Smart Bay', area: 'Gopalpura', address: 'Riddhi Siddhi Crossing, Gopalpura, Jaipur', lat: 26.8685, lng: 75.7782, rate: 25, slots: 14, facs: ['CCTV', 'Lighting', 'Bike Rack'] },
  { name: 'Triveni Nagar Market Lot', area: 'Gopalpura', address: 'Triveni Chauraha, Gopalpura Bypass, Jaipur', lat: 26.8614, lng: 75.7851, rate: 20, slots: 12, facs: ['Lighting', 'Bike Rack', 'CCTV'] },
  { name: 'Civil Lines Metro Park & Ride', area: 'Civil Lines', address: 'Ajmer Road, Civil Lines, Jaipur', lat: 26.9096, lng: 75.7812, rate: 25, slots: 14, facs: ['CCTV', 'Covered', '24/7 Security', 'Bike Rack', 'FASTag Entry'] },
  { name: 'Hawa Sadak Corporate Deck', area: 'Civil Lines', address: 'Hawa Sadak, Civil Lines, Jaipur', lat: 26.9022, lng: 75.7745, rate: 40, slots: 14, facs: ['Covered', 'CCTV', 'EV Charging', 'Lighting', '24/7 Security'] },
  { name: 'Sodala Elevated Road Lot', area: 'Civil Lines', address: 'Ram Nagar Crossing, Sodala, Jaipur', lat: 26.8986, lng: 75.7711, rate: 25, slots: 12, facs: ['CCTV', 'Lighting', 'Bike Rack'] },
  { name: 'SMS Hospital Multi-Storey Deck', area: 'JLN Marg', address: 'Sawai Man Singh Hospital Rd, JLN Marg, Jaipur', lat: 26.9068, lng: 75.8152, rate: 30, slots: 18, facs: ['24/7 Security', 'CCTV', 'Wheelchair Accessible', 'Restroom', 'Lighting'] },
  { name: 'Birla Mandir Foothill Lot', area: 'JLN Marg', address: 'Jawahar Lal Nehru Marg, Tilak Nagar, Jaipur', lat: 26.8921, lng: 75.8155, rate: 25, slots: 14, facs: ['Lighting', 'Restroom', '24/7 Security', 'Bike Rack'] },
  { name: 'Rajasthan University North Gate Lot', area: 'JLN Marg', address: 'JLN Marg, Bapu Nagar, Jaipur', lat: 26.8891, lng: 75.8139, rate: 15, slots: 16, facs: ['Lighting', 'Bike Rack', 'CCTV'] },
  { name: 'Central Park Gate 2 Smart Lot', area: 'JLN Marg', address: 'Prithviraj Road, Rambagh, Jaipur', lat: 26.9035, lng: 75.8091, rate: 30, slots: 16, facs: ['CCTV', 'Lighting', 'Restroom', 'Wheelchair Accessible', 'Bike Rack'] },
  { name: 'Malviya Nagar Apex Mall Garage', area: 'Malviya Nagar', address: 'Satkar Shopping Centre, Malviya Nagar, Jaipur', lat: 26.8594, lng: 75.8185, rate: 35, slots: 14, facs: ['Covered', 'CCTV', 'Lighting', 'Car Wash'] },
  { name: 'Calgiri Hospital Smart Lot', area: 'Malviya Nagar', address: 'Calgiri Marg, Malviya Nagar, Jaipur', lat: 26.8576, lng: 75.8261, rate: 25, slots: 12, facs: ['CCTV', '24/7 Security', 'Wheelchair Accessible', 'Restroom'] },
  { name: 'MNIT Jaipur Visitor Parking', area: 'Malviya Nagar', address: 'JLN Marg, Opposite WTP, Malviya Nagar, Jaipur', lat: 26.8639, lng: 75.8108, rate: 20, slots: 14, facs: ['Lighting', 'Bike Rack', 'CCTV', '24/7 Security'] },
  { name: 'Tonk Road Durgapura Plaza', area: 'Tonk Road', address: 'Durgapura Flyover, Tonk Road, Jaipur', lat: 26.8475, lng: 75.8012, rate: 30, slots: 14, facs: ['CCTV', 'Lighting', 'EV Charging', '24/7 Security'] },
  { name: 'Sitapura Industrial Tech Park Deck', area: 'Tonk Road', address: 'EPIP Gate 2, Sitapura, Tonk Road, Jaipur', lat: 26.7876, lng: 75.8271, rate: 25, slots: 18, facs: ['Covered', 'CCTV', 'EV Charging', '24/7 Security', 'FASTag Entry'] },
  { name: 'Chokhi Dhani Approach Lot', area: 'Tonk Road', address: '12 Miles Tonk Road, Sukhdeopura, Jaipur', lat: 26.7682, lng: 75.8351, rate: 35, slots: 16, facs: ['Lighting', 'Restroom', 'Valet', '24/7 Security'] },
  { name: 'Jagatpura Railway Crossing Hub', area: 'Jagatpura', address: 'Mahal Road, Jagatpura, Jaipur', lat: 26.8321, lng: 75.8529, rate: 20, slots: 14, facs: ['CCTV', 'Lighting', 'Bike Rack', '24/7 Security'] },
  { name: 'Akshay Patra Temple Smart Lot', area: 'Jagatpura', address: 'Mahal Road, Indira Gandhi Nagar, Jagatpura, Jaipur', lat: 26.8141, lng: 75.8626, rate: 20, slots: 16, facs: ['Lighting', 'Restroom', 'Wheelchair Accessible', 'Bike Rack'] },
  { name: 'Bombay Hospital Jagatpura Deck', area: 'Jagatpura', address: 'Mahal Road, Ramnagariya, Jagatpura, Jaipur', lat: 26.8091, lng: 75.8554, rate: 30, slots: 14, facs: ['Covered', 'CCTV', 'EV Charging', '24/7 Security', 'Wheelchair Accessible'] },
  { name: '200 Feet Bypass Ajmer Road Plaza', area: 'Ajmer Road', address: 'Heerapura, 200 Feet Bypass, Ajmer Road, Jaipur', lat: 26.8851, lng: 75.7322, rate: 25, slots: 16, facs: ['CCTV', '24/7 Security', 'FASTag Entry', 'Lighting', 'Car Wash'] },
  { name: 'Elements Mall Ajmer Road Garage', area: 'Ajmer Road', address: 'DCM Ajmer Road, Jaipur', lat: 26.8901, lng: 75.7582, rate: 40, slots: 16, facs: ['Covered', 'CCTV', 'EV Charging', 'Restroom', '24/7 Security'] },
  { name: 'Jal Mahal Lakefront Promenade Lot', area: 'Amer Road', address: 'Amer Road, Man Sagar Lake, Jaipur', lat: 26.9535, lng: 75.8461, rate: 35, slots: 18, facs: ['CCTV', 'Lighting', 'Restroom', '24/7 Security', 'Bike Rack'] },
  { name: 'Amer Fort Base Tourist Parking', area: 'Amer Road', address: 'Devisinghpura, Amer Road, Jaipur', lat: 26.9855, lng: 75.8513, rate: 50, slots: 20, facs: ['CCTV', '24/7 Security', 'Restroom', 'Wheelchair Accessible', 'EV Charging', 'Lighting'] },
  { name: 'MI Road Rajmandir Cinema Lot', area: 'MI Road', address: 'Bhagwan Das Road, Near Rajmandir, Jaipur', lat: 26.9159, lng: 75.8099, rate: 45, slots: 14, facs: ['CCTV', 'Valet', 'Lighting', '24/7 Security'] },
  { name: 'Bapu Nagar Gandhi Circle Smart Deck', area: 'JLN Marg', address: 'Tonk Road Crossing, Gandhi Nagar, Jaipur', lat: 26.8781, lng: 75.8045, rate: 30, slots: 14, facs: ['Covered', 'CCTV', 'EV Charging', 'Lighting'] },
  { name: 'Vidhyadhar Nagar Central Spine Lot', area: 'Bani Park', address: 'Sector 2, Central Spine, Vidhyadhar Nagar, Jaipur', lat: 26.9602, lng: 75.7782, rate: 25, slots: 16, facs: ['CCTV', 'Lighting', 'EV Charging', '24/7 Security', 'Car Wash'] },
];

const LOT_IMAGES = [
  'https://images.unsplash.com/photo-1506521781263-d8422e82f27a?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1590674899484-d5640e854abe?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1573348722427-f1d6819fdf98?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1545179605-1296651e9d43?auto=format&fit=crop&w=1000&q=80',
  'https://images.unsplash.com/photo-1621929747188-0b4dc28498d2?auto=format&fit=crop&w=1000&q=80',
];

const REVIEW_COMMENTS = [
  'Super smooth FASTag entry and clean lighting. Always my go-to spot in Jaipur.',
  'Easy to locate using the ParkX map and my QR code scanned instantly at the gate.',
  'Felt very safe leaving the car overnight. Security guards are polite and attentive.',
  'EV charger worked great and the covered bay kept the car cool in Jaipur heat.',
  'Good pricing compared to nearby lots. Slight wait during weekend evening rush.',
  'Spotless bays, wide turning radius for SUVs, and zero hassle on exit.',
  'Reserved online 15 minutes before reaching — slot was held and ready.',
];

async function main() {
  console.log('Seeding ParkX Jaipur database (simulated parking dataset)...');

  const passwordHashAdmin = await bcrypt.hash('Admin@1234', 12);
  const passwordHashUser = await bcrypt.hash('Demo@1234', 12);

  // 1. Demo Users
  const admin = await prisma.user.upsert({
    where: { email: 'admin@parkx.in' },
    update: {},
    create: {
      name: 'Arjun Sharma (Admin)',
      email: 'admin@parkx.in',
      passwordHash: passwordHashAdmin,
      role: 'ADMIN',
      phone: '+91 98290 00001',
      vehiclePlate: 'RJ14 CX 0001',
      vehicleType: VehicleType.EV,
      preferredFacilities: ['EV Charging', 'Covered', 'CCTV'],
    },
  });

  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@parkx.in' },
    update: {},
    create: {
      name: 'Priya Verma',
      email: 'demo@parkx.in',
      passwordHash: passwordHashUser,
      role: 'USER',
      phone: '+91 98290 12345',
      vehiclePlate: 'RJ14 PK 2026',
      vehicleType: VehicleType.SEDAN,
      preferredMaxPrice: 50,
      preferredFacilities: ['Covered', 'CCTV', '24/7 Security'],
    },
  });

  const extraUsers = await Promise.all([
    prisma.user.upsert({
      where: { email: 'rohan@parkx.in' },
      update: {},
      create: {
        name: 'Rohan Mehta',
        email: 'rohan@parkx.in',
        passwordHash: passwordHashUser,
        role: 'USER',
        phone: '+91 98290 22334',
        vehiclePlate: 'RJ14 EV 4401',
        vehicleType: VehicleType.EV,
        preferredMaxPrice: 60,
        preferredFacilities: ['EV Charging', 'Covered'],
      },
    }),
    prisma.user.upsert({
      where: { email: 'ananya@parkx.in' },
      update: {},
      create: {
        name: 'Ananya Rathore',
        email: 'ananya@parkx.in',
        passwordHash: passwordHashUser,
        role: 'USER',
        phone: '+91 98290 55667',
        vehiclePlate: 'RJ14 SC 7821',
        vehicleType: VehicleType.SUV,
        preferredMaxPrice: 45,
        preferredFacilities: ['24/7 Security', 'Valet'],
      },
    }),
  ]);

  const allReviewers = [demoUser, ...extraUsers];

  // 2. Seed ≥55 simulated parking lots around Jaipur
  const existingCount = await prisma.parkingLot.count();
  if (existingCount >= LOT_DEFINITIONS.length) {
    console.log(`Database already has ${existingCount} parking lots. Skipping duplicate lot creation.`);
    return;
  }

  const createdLots: Array<{ id: string; name: string; area: string; hourlyRate: number; slots: Array<{ id: string; slotCode: string }> }> = [];

  for (let i = 0; i < LOT_DEFINITIONS.length; i++) {
    const def = LOT_DEFINITIONS[i];
    const slug = slugify(`${def.name}-jaipur`);
    const primaryImg = LOT_IMAGES[i % LOT_IMAGES.length];
    const secondaryImg = LOT_IMAGES[(i + 2) % LOT_IMAGES.length];
    const is24h = i % 5 !== 0;

    const lot = await prisma.parkingLot.upsert({
      where: { slug },
      update: {},
      create: {
        name: def.name,
        slug,
        description: `[Simulated Demo Data] Smart sensor-enabled parking facility located in ${def.area}, Jaipur. Features real-time bay monitoring, dynamic pricing, and instant QR check-in.`,
        address: def.address,
        city: 'Jaipur',
        area: def.area,
        latitude: def.lat,
        longitude: def.lng,
        hourlyRate: def.rate,
        dailyMaxRate: def.rate * 7,
        openTime: is24h ? '00:00' : '06:00',
        closeTime: is24h ? '23:59' : '23:00',
        is24Hours: is24h,
        isActive: true,
        isSimulated: true,
        facilities: def.facs,
        imageUrl: primaryImg,
        images: [primaryImg, secondaryImg],
        ratingAvg: 0,
        ratingCount: 0,
      },
      include: { slots: true },
    });

    let slots = lot.slots;
    if (slots.length === 0) {
      const slotData = Array.from({ length: def.slots }, (_, sIdx) => {
        const floor = sIdx < Math.ceil(def.slots / 2) ? 'G' : 'B1';
        const prefix = floor === 'G' ? 'A' : 'B';
        const num = String((sIdx % Math.ceil(def.slots / 2)) + 1).padStart(2, '0');
        let slotType: SlotType = SlotType.STANDARD;
        let priceMultiplier = 1.0;

        if (def.facs.includes('EV Charging') && sIdx < 2) {
          slotType = SlotType.EV;
          priceMultiplier = 1.25;
        } else if (sIdx === 2) {
          slotType = SlotType.ACCESSIBLE;
          priceMultiplier = 1.0;
        } else if (sIdx === 3) {
          slotType = SlotType.LARGE;
          priceMultiplier = 1.15;
        } else if (sIdx === def.slots - 1) {
          slotType = SlotType.BIKE;
          priceMultiplier = 0.5;
        }

        // Deterministic initial status mix so map looks alive
        const roll = (i * 7 + sIdx * 13) % 20;
        let status: SlotStatus = SlotStatus.AVAILABLE;
        let sensorOccupied = false;
        if (roll < 4) {
          status = SlotStatus.OCCUPIED;
          sensorOccupied = true;
        } else if (roll === 4) {
          status = SlotStatus.RESERVED;
          sensorOccupied = false;
        } else if (roll === 19 && sIdx > 5) {
          status = SlotStatus.MAINTENANCE;
          sensorOccupied = false;
        }

        return {
          lotId: lot.id,
          slotCode: `${prefix}${num}`,
          floor,
          slotType,
          priceMultiplier,
          status,
          sensorId: `IOT-JPR-${String(i + 1).padStart(2, '0')}-${prefix}${num}`,
          sensorOccupied,
          lastSensorAt: new Date(Date.now() - (sIdx * 4 + 1) * 60_000),
        };
      });

      await prisma.parkingSlot.createMany({ data: slotData, skipDuplicates: true });
      slots = await prisma.parkingSlot.findMany({ where: { lotId: lot.id }, orderBy: { slotCode: 'asc' } });
    }

    // Reviews per lot
    let ratingSum = 0;
    let ratingCount = 0;
    for (let r = 0; r < Math.min(allReviewers.length, 2 + (i % 2)); r++) {
      const reviewer = allReviewers[(i + r) % allReviewers.length];
      const rating = 3 + ((i + r * 2) % 3); // 3, 4, or 5
      await prisma.review.upsert({
        where: { lotId_userId: { lotId: lot.id, userId: reviewer.id } },
        update: {},
        create: {
          lotId: lot.id,
          userId: reviewer.id,
          rating,
          comment: REVIEW_COMMENTS[(i + r) % REVIEW_COMMENTS.length],
        },
      });
      ratingSum += rating;
      ratingCount++;
    }

    await prisma.parkingLot.update({
      where: { id: lot.id },
      data: {
        ratingAvg: Math.round((ratingSum / ratingCount) * 10) / 10,
        ratingCount,
      },
    });

    createdLots.push({
      id: lot.id,
      name: lot.name,
      area: lot.area,
      hourlyRate: def.rate,
      slots: slots.map((s) => ({ id: s.id, slotCode: s.slotCode })),
    });
  }

  // 3. Seed realistic historical + upcoming bookings for analytics charts
  const bookingCount = await prisma.booking.count();
  if (bookingCount === 0 && createdLots.length > 0) {
    const now = Date.now();
    const hourMs = 3_600_000;
    const dayMs = 86_400_000;

    // 14 days of completed bookings for Recharts revenue/trends
    for (let d = 13; d >= 1; d--) {
      const bookingsForDay = 2 + (d % 4);
      for (let k = 0; k < bookingsForDay; k++) {
        const lot = createdLots[(d * 3 + k * 5) % createdLots.length];
        const slot = lot.slots[k % lot.slots.length];
        const user = allReviewers[(d + k) % allReviewers.length];
        const startHour = 9 + ((d + k * 3) % 11);
        const start = new Date(now - d * dayMs);
        start.setHours(startHour, 0, 0, 0);
        const durationHrs = 1 + ((d + k) % 3);
        const end = new Date(start.getTime() + durationHrs * hourMs);
        const base = lot.hourlyRate * durationHrs;
        const serviceFee = Math.round(base * 0.05 * 100) / 100;
        const gstAmount = Math.round((base + serviceFee) * 0.18 * 100) / 100;
        const total = Math.round((base + serviceFee + gstAmount) * 100) / 100;
        const code = `PKX-HIST-${String(d).padStart(2, '0')}${k}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

        const status: BookingStatus = k === 3 && d % 3 === 0 ? BookingStatus.CANCELLED : BookingStatus.COMPLETED;

        const created = await prisma.booking.create({
          data: {
            bookingCode: code,
            userId: user.id,
            lotId: lot.id,
            slotId: slot.id,
            vehiclePlate: user.vehiclePlate ?? 'RJ14 PK 1001',
            vehicleType: user.vehicleType,
            startTime: start,
            endTime: end,
            status,
            baseAmount: base,
            serviceFee,
            gstAmount,
            totalAmount: total,
            demandMultiplier: 1.0,
            qrToken: `QR-${crypto.randomBytes(16).toString('hex')}`,
            cancelledAt: status === BookingStatus.CANCELLED ? start : null,
            checkedInAt: status === BookingStatus.COMPLETED ? start : null,
            createdAt: new Date(start.getTime() - 2 * hourMs),
          },
        });

        await prisma.payment.create({
          data: {
            bookingId: created.id,
            amount: total,
            currency: 'INR',
            status: status === BookingStatus.CANCELLED ? PaymentStatus.REFUNDED : PaymentStatus.PAID,
            method: 'SIMULATED_UPI',
            transactionRef: `TXN-SIM-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
            paidAt: new Date(start.getTime() - 2 * hourMs),
          },
        });
      }
    }

    // 2 upcoming confirmed bookings for demo user
    for (let u = 0; u < 2; u++) {
      const lot = createdLots[u];
      const slot = lot.slots[lot.slots.length - 2];
      const start = new Date(now + (u + 2) * hourMs);
      start.setMinutes(0, 0, 0);
      const end = new Date(start.getTime() + 2 * hourMs);
      const base = lot.hourlyRate * 2;
      const serviceFee = Math.round(base * 0.05 * 100) / 100;
      const gstAmount = Math.round((base + serviceFee) * 0.18 * 100) / 100;
      const total = Math.round((base + serviceFee + gstAmount) * 100) / 100;

      const created = await prisma.booking.create({
        data: {
          bookingCode: `PKX-DEMO-${u + 1}${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
          userId: demoUser.id,
          lotId: lot.id,
          slotId: slot.id,
          vehiclePlate: demoUser.vehiclePlate ?? 'RJ14 PK 2026',
          vehicleType: demoUser.vehicleType,
          startTime: start,
          endTime: end,
          status: BookingStatus.CONFIRMED,
          baseAmount: base,
          serviceFee,
          gstAmount,
          totalAmount: total,
          demandMultiplier: 1.0,
          qrToken: `QR-${crypto.randomBytes(16).toString('hex')}`,
        },
      });

      await prisma.payment.create({
        data: {
          bookingId: created.id,
          amount: total,
          currency: 'INR',
          status: PaymentStatus.PAID,
          method: 'SIMULATED_UPI',
          transactionRef: `TXN-SIM-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
          paidAt: new Date(),
        },
      });

      await prisma.notification.create({
        data: {
          userId: demoUser.id,
          type: NotificationType.BOOKING_CONFIRMED,
          title: 'Upcoming Reservation Confirmed',
          message: `Slot ${slot.slotCode} at ${lot.name} is reserved for you. Show your QR pass at entry.`,
          metadata: { bookingId: created.id, lotId: lot.id },
        },
      });
    }

    // Welcome notification for admin
    await prisma.notification.create({
      data: {
        userId: admin.id,
        type: NotificationType.SYSTEM,
        title: 'ParkX Jaipur Network Online',
        message: `${createdLots.length} simulated smart parking locations are live with IoT sensor monitoring.`,
      },
    });
  }

  console.log(`Seed complete: ${LOT_DEFINITIONS.length} Jaipur parking lots, ${JAIPUR_AREAS.length} areas.`);
  console.log('Demo accounts:');
  console.log('  Admin: admin@parkx.in / Admin@1234');
  console.log('  User : demo@parkx.in  / Demo@1234');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
