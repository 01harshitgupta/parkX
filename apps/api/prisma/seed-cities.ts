import 'dotenv/config';
import { PrismaClient, SlotStatus, SlotType } from '@prisma/client';

const prisma = new PrismaClient();

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

const CITY_IMAGES = [
  'https://images.unsplash.com/photo-1506521781263-d8422e82f27a?auto=format&fit=crop&w=800&q=75',
  'https://images.unsplash.com/photo-1590674899484-d5640e854abe?auto=format&fit=crop&w=800&q=75',
  'https://images.unsplash.com/photo-1573348722427-f1d6819fdf98?auto=format&fit=crop&w=800&q=75',
  'https://images.unsplash.com/photo-1545179605-1296651e9d43?auto=format&fit=crop&w=800&q=75',
  'https://images.unsplash.com/photo-1621929747188-0b4dc28498d2?auto=format&fit=crop&w=800&q=75',
];

const EXTRA_CITY_LOTS: Array<{
  city: string;
  name: string;
  area: string;
  address: string;
  lat: number;
  lng: number;
  rate: number;
  slots: number;
  facs: string[];
}> = [
  // GURUGRAM (14 lots)
  { city: 'Gurugram', name: 'DLF Cyber Hub Basement P1', area: 'Cyber City', address: 'DLF Phase 2, NH-48, Gurugram', lat: 28.4950, lng: 77.0895, rate: 80, slots: 16, facs: ['Covered', 'EV Charging', 'CCTV', '24/7 Security', 'FASTag Entry'] },
  { city: 'Gurugram', name: 'Ambience Mall Smart Deck', area: 'NH-48', address: 'Ambience Island, DLF Phase 3, Gurugram', lat: 28.5042, lng: 77.0968, rate: 70, slots: 16, facs: ['Covered', 'CCTV', 'Valet', 'EV Charging', 'Restroom'] },
  { city: 'Gurugram', name: 'MG Road Metro Park & Ride', area: 'MG Road', address: 'Mehrauli-Gurgaon Rd, Sector 25, Gurugram', lat: 28.4795, lng: 77.0801, rate: 45, slots: 14, facs: ['CCTV', '24/7 Security', 'FASTag Entry', 'Lighting'] },
  { city: 'Gurugram', name: 'Sector 29 Leisure Valley Lot', area: 'Sector 29', address: 'Main Market, Sector 29, Gurugram', lat: 28.4694, lng: 77.0628, rate: 60, slots: 14, facs: ['Valet', 'CCTV', 'Lighting', '24/7 Security'] },
  { city: 'Gurugram', name: 'HUDA City Centre Plaza', area: 'Sector 29', address: 'Millennium City Centre Metro, Gurugram', lat: 28.4593, lng: 77.0725, rate: 40, slots: 16, facs: ['Covered', 'CCTV', 'FASTag Entry', 'Bike Rack'] },
  { city: 'Gurugram', name: 'Galleria Market Underground', area: 'DLF Phase 4', address: 'Galleria Boulevard, DLF Phase 4, Gurugram', lat: 28.4673, lng: 77.0819, rate: 65, slots: 12, facs: ['Covered', 'CCTV', 'EV Charging', 'Lighting'] },
  { city: 'Gurugram', name: 'Golf Course Road Horizon Deck', area: 'Golf Course Road', address: 'One Horizon Center, Sector 43, Gurugram', lat: 28.4508, lng: 77.0972, rate: 75, slots: 14, facs: ['Covered', 'EV Charging', 'Valet', '24/7 Security', 'Wheelchair Accessible'] },
  { city: 'Gurugram', name: 'Sohna Road Omaxe Celebration', area: 'Sohna Road', address: 'Subhash Chowk, Sector 48, Gurugram', lat: 28.4193, lng: 77.0375, rate: 40, slots: 14, facs: ['CCTV', 'Lighting', 'Covered', 'Restroom'] },
  { city: 'Gurugram', name: 'Udyog Vihar Phase 4 Tech Lot', area: 'Udyog Vihar', address: 'Plot 21, Udyog Vihar Phase 4, Gurugram', lat: 28.4979, lng: 77.0802, rate: 50, slots: 14, facs: ['CCTV', '24/7 Security', 'EV Charging', 'FASTag Entry'] },
  { city: 'Gurugram', name: 'Sector 14 HUDA Market Bay', area: 'Sector 14', address: 'Old Delhi Road, Sector 14, Gurugram', lat: 28.4706, lng: 77.0436, rate: 35, slots: 12, facs: ['Lighting', 'CCTV', 'Bike Rack'] },
  { city: 'Gurugram', name: 'Cyber Park Unitech Deck', area: 'Sector 39', address: 'Jharsa Road, Sector 39, Gurugram', lat: 28.4423, lng: 77.0561, rate: 50, slots: 14, facs: ['Covered', 'CCTV', '24/7 Security', 'EV Charging'] },
  { city: 'Gurugram', name: 'WorldMark Sector 65 Plaza', area: 'Golf Course Ext', address: 'Maidawas Road, Sector 65, Gurugram', lat: 28.4041, lng: 77.0686, rate: 55, slots: 14, facs: ['Covered', 'EV Charging', 'Valet', 'Lighting'] },
  { city: 'Gurugram', name: 'Medanta Medicity Visitor Deck', area: 'Sector 38', address: 'CH Baktawar Singh Rd, Sector 38, Gurugram', lat: 28.4395, lng: 77.0405, rate: 40, slots: 16, facs: ['24/7 Security', 'Wheelchair Accessible', 'CCTV', 'Restroom'] },
  { city: 'Gurugram', name: 'Sadar Bazaar Civic Smart Lot', area: 'Old Gurugram', address: 'Fountain Chowk, Sadar Bazaar, Gurugram', lat: 28.4626, lng: 77.0281, rate: 30, slots: 12, facs: ['Lighting', 'CCTV', 'Bike Rack'] },

  // HYDERABAD (14 lots)
  { city: 'Hyderabad', name: 'HITEC City Cyber Towers Deck', area: 'HITEC City', address: 'Madhapur Main Rd, HITEC City, Hyderabad', lat: 17.4504, lng: 78.3808, rate: 50, slots: 16, facs: ['Covered', 'EV Charging', 'CCTV', '24/7 Security', 'FASTag Entry'] },
  { city: 'Hyderabad', name: 'Inorbit Mall Mindspace Garage', area: 'HITEC City', address: 'Mindspace Madhapur Rd, Hyderabad', lat: 17.4344, lng: 78.3866, rate: 55, slots: 16, facs: ['Covered', 'CCTV', 'EV Charging', 'Restroom', 'Wheelchair Accessible'] },
  { city: 'Hyderabad', name: 'Gachibowli Financial Dist Hub', area: 'Gachibowli', address: 'Nanakramguda Rd, Gachibowli, Hyderabad', lat: 17.4239, lng: 78.3489, rate: 45, slots: 14, facs: ['Covered', 'CCTV', 'EV Charging', '24/7 Security'] },
  { city: 'Hyderabad', name: 'Banjara Hills Road 12 Plaza', area: 'Banjara Hills', address: 'Road No. 12, Banjara Hills, Hyderabad', lat: 17.4126, lng: 78.4384, rate: 60, slots: 12, facs: ['Valet', 'CCTV', 'Covered', 'Lighting'] },
  { city: 'Hyderabad', name: 'GVK One Mall Underground', area: 'Banjara Hills', address: 'Road No. 1, Banjara Hills, Hyderabad', lat: 17.4193, lng: 78.4487, rate: 55, slots: 16, facs: ['Covered', 'CCTV', 'EV Charging', '24/7 Security', 'Restroom'] },
  { city: 'Hyderabad', name: 'Jubilee Hills Checkpost Lot', area: 'Jubilee Hills', address: 'Road No. 36, Jubilee Hills, Hyderabad', lat: 17.4326, lng: 78.4071, rate: 50, slots: 14, facs: ['CCTV', 'Valet', 'Lighting', '24/7 Security'] },
  { city: 'Hyderabad', name: 'Kondapur Sarath City Capital', area: 'Kondapur', address: 'Gachibowli-Miyapur Rd, Kondapur, Hyderabad', lat: 17.4577, lng: 78.3636, rate: 45, slots: 16, facs: ['Covered', 'CCTV', 'FASTag Entry', 'EV Charging', 'Restroom'] },
  { city: 'Hyderabad', name: 'RGIA Airport Multi-Level P2', area: 'Shamshabad', address: 'Rajiv Gandhi Intl Airport, Hyderabad', lat: 17.2403, lng: 78.4294, rate: 80, slots: 18, facs: ['Covered', '24/7 Security', 'CCTV', 'EV Charging', 'FASTag Entry', 'Wheelchair Accessible'] },
  { city: 'Hyderabad', name: 'Secunderabad Railway Smart Lot', area: 'Secunderabad', address: 'Station Road, Secunderabad, Hyderabad', lat: 17.4344, lng: 78.5013, rate: 30, slots: 16, facs: ['CCTV', '24/7 Security', 'Lighting', 'FASTag Entry'] },
  { city: 'Hyderabad', name: 'Begumpet Lifestyle Plaza', area: 'Begumpet', address: 'Kundanbagh, Begumpet, Hyderabad', lat: 17.4426, lng: 78.4581, rate: 40, slots: 14, facs: ['Covered', 'CCTV', 'Lighting', 'Bike Rack'] },
  { city: 'Hyderabad', name: 'Charminar Heritage Zone Bay', area: 'Old City', address: 'Pathergatti, Near Charminar, Hyderabad', lat: 17.3616, lng: 78.4747, rate: 25, slots: 14, facs: ['24/7 Security', 'Lighting', 'Restroom', 'Bike Rack'] },
  { city: 'Hyderabad', name: 'Necklace Road Tank Bund Lot', area: 'Tank Bund', address: 'PV Narasimha Rao Marg, Hyderabad', lat: 17.4239, lng: 78.4738, rate: 30, slots: 14, facs: ['Lighting', 'CCTV', 'Restroom', 'Bike Rack'] },
  { city: 'Hyderabad', name: 'Ameerpet Metro Interchange', area: 'Ameerpet', address: 'NH 65, Ameerpet, Hyderabad', lat: 17.4375, lng: 78.4482, rate: 30, slots: 14, facs: ['CCTV', 'Lighting', 'Bike Rack', 'FASTag Entry'] },
  { city: 'Hyderabad', name: 'Madhapur Durgam Cheruvu Bay', area: 'Madhapur', address: 'Cable Bridge Approach, Madhapur, Hyderabad', lat: 17.4309, lng: 78.3935, rate: 40, slots: 12, facs: ['CCTV', 'Lighting', 'EV Charging'] },

  // BENGALURU (15 lots)
  { city: 'Bengaluru', name: 'Indiranagar 100 Feet Rd Hub', area: 'Indiranagar', address: '100 Feet Rd, HAL 2nd Stage, Bengaluru', lat: 12.9719, lng: 77.6412, rate: 70, slots: 14, facs: ['Covered', 'EV Charging', 'CCTV', 'Valet', '24/7 Security'] },
  { city: 'Bengaluru', name: 'Koramangala Sony World Deck', area: 'Koramangala', address: '80 Feet Rd, Koramangala 4th Block, Bengaluru', lat: 12.9352, lng: 77.6245, rate: 60, slots: 14, facs: ['CCTV', 'EV Charging', 'Lighting', '24/7 Security'] },
  { city: 'Bengaluru', name: 'Forum South Koramangala Hub', area: 'Koramangala', address: 'Hosur Rd, Koramangala, Bengaluru', lat: 12.9345, lng: 77.6114, rate: 65, slots: 16, facs: ['Covered', 'CCTV', 'FASTag Entry', 'Restroom', 'EV Charging'] },
  { city: 'Bengaluru', name: 'UB City Executive Garage', area: 'MG Road', address: '24 Vittal Mallya Rd, Ashok Nagar, Bengaluru', lat: 12.9716, lng: 77.5960, rate: 100, slots: 14, facs: ['Covered', 'Valet', 'EV Charging', '24/7 Security', 'Car Wash'] },
  { city: 'Bengaluru', name: 'Garuda Mall Brigade Rd Deck', area: 'MG Road', address: 'Magrath Rd, Ashok Nagar, Bengaluru', lat: 12.9702, lng: 77.6099, rate: 70, slots: 16, facs: ['Covered', 'CCTV', '24/7 Security', 'Restroom'] },
  { city: 'Bengaluru', name: 'Whitefield ITPL Multi-Level', area: 'Whitefield', address: 'ITPB Main Rd, Whitefield, Bengaluru', lat: 12.9854, lng: 77.7361, rate: 45, slots: 16, facs: ['Covered', 'EV Charging', 'CCTV', 'FASTag Entry', '24/7 Security'] },
  { city: 'Bengaluru', name: 'Phoenix Marketcity Whitefield', area: 'Whitefield', address: 'Mahadevapura, Whitefield Main Rd, Bengaluru', lat: 12.9958, lng: 77.6964, rate: 60, slots: 16, facs: ['Covered', 'CCTV', 'EV Charging', 'Wheelchair Accessible', 'Restroom'] },
  { city: 'Bengaluru', name: 'Electronic City Phase 1 Hub', area: 'Electronic City', address: 'Hosur Rd, Phase 1, Bengaluru', lat: 12.8456, lng: 77.6603, rate: 35, slots: 16, facs: ['Covered', 'CCTV', 'EV Charging', '24/7 Security', 'FASTag Entry'] },
  { city: 'Bengaluru', name: 'HSR Layout 27th Main Smart Lot', area: 'HSR Layout', address: '27th Main Rd, Sector 1, HSR, Bengaluru', lat: 12.9121, lng: 77.6446, rate: 45, slots: 14, facs: ['CCTV', 'EV Charging', 'Lighting', 'Bike Rack'] },
  { city: 'Bengaluru', name: 'Jayanagar 4th Block Complex', area: 'Jayanagar', address: '11th Main, Jayanagar 4th Block, Bengaluru', lat: 12.9250, lng: 77.5938, rate: 40, slots: 14, facs: ['CCTV', 'Lighting', 'Restroom', 'Bike Rack'] },
  { city: 'Bengaluru', name: 'Manyata Tech Park Gate 2', area: 'Hebbal', address: 'Outer Ring Rd, Nagavara, Bengaluru', lat: 13.0454, lng: 77.6203, rate: 45, slots: 16, facs: ['Covered', 'EV Charging', 'CCTV', 'FASTag Entry', '24/7 Security'] },
  { city: 'Bengaluru', name: 'Orion Mall Rajajinagar Deck', area: 'Rajajinagar', address: 'Dr Rajkumar Rd, Malleshwaram, Bengaluru', lat: 13.0110, lng: 77.5549, rate: 60, slots: 16, facs: ['Covered', 'CCTV', 'EV Charging', 'Restroom', 'Wheelchair Accessible'] },
  { city: 'Bengaluru', name: 'Majestic Kempegowda Bus Hub', area: 'Majestic', address: 'Tank Bund Rd, Gandhinagar, Bengaluru', lat: 12.9776, lng: 77.5713, rate: 35, slots: 16, facs: ['CCTV', '24/7 Security', 'Lighting', 'Bike Rack'] },
  { city: 'Bengaluru', name: 'KIA Airport Terminal 1 P4', area: 'Devanahalli', address: 'Kempegowda Intl Airport, Bengaluru', lat: 13.1986, lng: 77.7066, rate: 90, slots: 18, facs: ['Covered', '24/7 Security', 'CCTV', 'EV Charging', 'FASTag Entry', 'Wheelchair Accessible'] },
  { city: 'Bengaluru', name: 'Bellandur EcoSpace Deck', area: 'Bellandur', address: 'Outer Ring Rd, Bellandur, Bengaluru', lat: 12.9279, lng: 77.6762, rate: 50, slots: 14, facs: ['Covered', 'CCTV', 'EV Charging', '24/7 Security'] },

  // PUNE (14 lots)
  { city: 'Pune', name: 'Koregaon Park North Main Plaza', area: 'Koregaon Park', address: 'Lane 6, North Main Rd, Koregaon Park, Pune', lat: 18.5362, lng: 73.8939, rate: 50, slots: 14, facs: ['CCTV', 'Valet', 'EV Charging', 'Lighting'] },
  { city: 'Pune', name: 'Phoenix Marketcity Viman Nagar', area: 'Viman Nagar', address: 'Nagar Road, Viman Nagar, Pune', lat: 18.5621, lng: 73.9168, rate: 50, slots: 16, facs: ['Covered', 'CCTV', 'EV Charging', 'Restroom', 'Wheelchair Accessible'] },
  { city: 'Pune', name: 'Hinjewadi Phase 1 IT Deck', area: 'Hinjewadi', address: 'Rajiv Gandhi Infotech Park, Pune', lat: 18.5912, lng: 73.7389, rate: 35, slots: 16, facs: ['Covered', 'CCTV', 'EV Charging', 'FASTag Entry', '24/7 Security'] },
  { city: 'Pune', name: 'Hinjewadi Phase 2 Qubix Lot', area: 'Hinjewadi', address: 'Blue Ridge Approach, Phase 2, Pune', lat: 18.5824, lng: 73.7097, rate: 30, slots: 14, facs: ['CCTV', '24/7 Security', 'Lighting', 'Bike Rack'] },
  { city: 'Pune', name: 'Magarpatta Cybercity Deck', area: 'Hadapsar', address: 'Magarpatta City, Hadapsar, Pune', lat: 18.5158, lng: 73.9272, rate: 40, slots: 16, facs: ['Covered', 'CCTV', 'EV Charging', '24/7 Security'] },
  { city: 'Pune', name: 'FC Road Goodluck Chowk Lot', area: 'Shivajinagar', address: 'Fergusson College Rd, Deccan, Pune', lat: 18.5196, lng: 73.8415, rate: 35, slots: 12, facs: ['CCTV', 'Lighting', 'Bike Rack'] },
  { city: 'Pune', name: 'Baner Balewadi High Street', area: 'Baner', address: 'Balewadi High St, Baner, Pune', lat: 18.5683, lng: 73.7765, rate: 45, slots: 14, facs: ['Covered', 'CCTV', 'EV Charging', 'Valet'] },
  { city: 'Pune', name: 'Wakad Millenium Mall Garage', area: 'Wakad', address: 'Wakad Rd, Pimpri-Chinchwad, Pune', lat: 18.5987, lng: 73.7606, rate: 35, slots: 14, facs: ['Covered', 'CCTV', 'Lighting', 'Restroom'] },
  { city: 'Pune', name: 'Pune Junction Railway Plaza', area: 'Camp', address: 'Raja Bahadur Mill Rd, Pune', lat: 18.5289, lng: 73.8744, rate: 30, slots: 16, facs: ['CCTV', '24/7 Security', 'Lighting', 'FASTag Entry'] },
  { city: 'Pune', name: 'Pune Airport Lohegaon Deck', area: 'Viman Nagar', address: 'New Airport Rd, Lohegaon, Pune', lat: 18.5822, lng: 73.9197, rate: 65, slots: 16, facs: ['Covered', '24/7 Security', 'CCTV', 'EV Charging', 'FASTag Entry'] },
  { city: 'Pune', name: 'Kothrud Karve Statue Lot', area: 'Kothrud', address: 'Karve Road, Kothrud, Pune', lat: 18.5074, lng: 73.8077, rate: 25, slots: 12, facs: ['Lighting', 'CCTV', 'Bike Rack'] },
  { city: 'Pune', name: 'Pavillion Mall SB Road Deck', area: 'Shivajinagar', address: 'Senapati Bapat Rd, Pune', lat: 18.5339, lng: 73.8299, rate: 50, slots: 14, facs: ['Covered', 'CCTV', 'EV Charging', 'Restroom'] },
  { city: 'Pune', name: 'Aundh Westend Smart Lot', area: 'Aundh', address: 'ITI Road, Aundh, Pune', lat: 18.5612, lng: 73.8074, rate: 40, slots: 14, facs: ['Covered', 'CCTV', 'Lighting', '24/7 Security'] },
  { city: 'Pune', name: 'Swargate Metro Transit Hub', area: 'Swargate', address: 'Jedhe Chowk, Swargate, Pune', lat: 18.5018, lng: 73.8636, rate: 25, slots: 14, facs: ['CCTV', '24/7 Security', 'Bike Rack', 'Lighting'] },

  // CHANDIGARH (12 lots)
  { city: 'Chandigarh', name: 'Sector 17 Plaza Underground', area: 'Sector 17', address: 'Bridge Market, Sector 17C, Chandigarh', lat: 30.7400, lng: 76.7821, rate: 30, slots: 16, facs: ['Covered', 'CCTV', '24/7 Security', 'Lighting', 'Wheelchair Accessible'] },
  { city: 'Chandigarh', name: 'Elante Mall Multi-Level Deck', area: 'Industrial Area', address: '178 Purv Marg, Phase I, Chandigarh', lat: 30.7056, lng: 76.8013, rate: 45, slots: 18, facs: ['Covered', 'CCTV', 'EV Charging', 'FASTag Entry', 'Restroom', 'Wheelchair Accessible'] },
  { city: 'Chandigarh', name: 'Sukhna Lake Promenade Lot', area: 'Sector 1', address: 'Lake Road, Sector 1, Chandigarh', lat: 30.7421, lng: 76.8188, rate: 25, slots: 16, facs: ['Lighting', '24/7 Security', 'Restroom', 'Bike Rack'] },
  { city: 'Chandigarh', name: 'Sector 22 Shastri Market Bay', area: 'Sector 22', address: 'Himalaya Marg, Sector 22B, Chandigarh', lat: 30.7315, lng: 76.7745, rate: 25, slots: 14, facs: ['CCTV', 'Lighting', 'Bike Rack'] },
  { city: 'Chandigarh', name: 'Sector 35 Food Street Smart Lot', area: 'Sector 35', address: 'Sector 35C Inner Market, Chandigarh', lat: 30.7224, lng: 76.7610, rate: 30, slots: 14, facs: ['CCTV', 'Lighting', '24/7 Security', 'EV Charging'] },
  { city: 'Chandigarh', name: 'Rock Garden Visitor Parking', area: 'Sector 1', address: 'Uttar Marg, Sector 1, Chandigarh', lat: 30.7525, lng: 76.8101, rate: 20, slots: 14, facs: ['Lighting', 'Restroom', 'Wheelchair Accessible', 'Bike Rack'] },
  { city: 'Chandigarh', name: 'Rajiv Gandhi IT Park Deck', area: 'IT Park', address: 'Kishangarh, IT Park, Chandigarh', lat: 30.7294, lng: 76.8453, rate: 35, slots: 16, facs: ['Covered', 'CCTV', 'EV Charging', 'FASTag Entry', '24/7 Security'] },
  { city: 'Chandigarh', name: 'ISBT Sector 43 Park & Ride', area: 'Sector 43', address: 'Vikas Marg, Sector 43, Chandigarh', lat: 30.7186, lng: 76.7438, rate: 20, slots: 16, facs: ['CCTV', '24/7 Security', 'Lighting', 'Bike Rack'] },
  { city: 'Chandigarh', name: 'Chandigarh Railway Station Lot', area: 'Daria', address: 'Railway Rd, Phase 1, Chandigarh', lat: 30.7016, lng: 76.8214, rate: 30, slots: 16, facs: ['CCTV', '24/7 Security', 'FASTag Entry', 'Lighting'] },
  { city: 'Chandigarh', name: 'Sector 9 Madhya Marg Plaza', area: 'Sector 9', address: 'Madhya Marg, Sector 9D, Chandigarh', lat: 30.7468, lng: 76.7945, rate: 40, slots: 12, facs: ['Covered', 'CCTV', 'EV Charging', 'Valet'] },
  { city: 'Chandigarh', name: 'PGIMER Hospital Visitor Deck', area: 'Sector 12', address: 'Madhya Marg, Sector 12, Chandigarh', lat: 30.7649, lng: 76.7751, rate: 20, slots: 16, facs: ['24/7 Security', 'Wheelchair Accessible', 'Restroom', 'CCTV'] },
  { city: 'Chandigarh', name: 'Rose Garden Sector 16 Bay', area: 'Sector 16', address: 'Jan Marg, Sector 16, Chandigarh', lat: 30.7461, lng: 76.7803, rate: 20, slots: 12, facs: ['Lighting', 'Restroom', 'Bike Rack'] },
];

const COMMENTS = [
  'Clean bays, smooth QR entry, and accurate live availability.',
  'Easy to spot right off the main road. EV charger worked without issues.',
  'Fair hourly pricing compared to neighboring lots and felt very secure.',
  'Wide spaces for SUVs and bright lighting even late at night.',
];

async function main() {
  console.log('Seeding multi-city ParkX expansion (Gurugram, Hyderabad, Bengaluru, Pune, Chandigarh)...');

  const reviewers = await prisma.user.findMany({ take: 3 });
  let added = 0;

  for (let i = 0; i < EXTRA_CITY_LOTS.length; i++) {
    const def = EXTRA_CITY_LOTS[i];
    const slug = slugify(`${def.name}-${def.city}`);
    const existing = await prisma.parkingLot.findUnique({ where: { slug } });
    if (existing) continue;

    const img = CITY_IMAGES[i % CITY_IMAGES.length];
    const lot = await prisma.parkingLot.create({
      data: {
        name: def.name,
        slug,
        description: `[Simulated Demo Data] Smart parking hub in ${def.area}, ${def.city} featuring live bay monitoring, transparent dynamic pricing, and instant QR check-in.`,
        address: def.address,
        city: def.city,
        area: def.area,
        latitude: def.lat,
        longitude: def.lng,
        hourlyRate: def.rate,
        dailyMaxRate: def.rate * 7,
        openTime: '00:00',
        closeTime: '23:59',
        is24Hours: true,
        isActive: true,
        isSimulated: true,
        facilities: def.facs,
        imageUrl: img,
        images: [img],
        ratingAvg: 4 + ((i % 9) * 0.1),
        ratingCount: Math.min(reviewers.length, 2),
      },
    });

    const prefixTag = def.city.slice(0, 3).toUpperCase();
    const slotData = Array.from({ length: def.slots }, (_, sIdx) => {
      const floor = sIdx < Math.ceil(def.slots / 2) ? 'G' : 'B1';
      const prefix = floor === 'G' ? 'A' : 'B';
      const num = String((sIdx % Math.ceil(def.slots / 2)) + 1).padStart(2, '0');
      const isEv = def.facs.includes('EV Charging') && sIdx < 2;
      const roll = (i * 5 + sIdx * 11) % 20;
      let status: SlotStatus = SlotStatus.AVAILABLE;
      let sensorOccupied = false;
      if (roll < 5) {
        status = SlotStatus.OCCUPIED;
        sensorOccupied = true;
      } else if (roll === 5) {
        status = SlotStatus.RESERVED;
      }
      return {
        lotId: lot.id,
        slotCode: `${prefix}${num}`,
        floor,
        slotType: isEv ? SlotType.EV : sIdx === 2 ? SlotType.LARGE : SlotType.STANDARD,
        priceMultiplier: isEv ? 1.2 : sIdx === 2 ? 1.1 : 1.0,
        status,
        sensorId: `IOT-${prefixTag}-${String(i + 1).padStart(2, '0')}-${prefix}${num}`,
        sensorOccupied,
        lastSensorAt: new Date(Date.now() - (sIdx * 3 + 1) * 60_000),
      };
    });

    await prisma.parkingSlot.createMany({ data: slotData, skipDuplicates: true });

    for (let r = 0; r < Math.min(reviewers.length, 2); r++) {
      await prisma.review.upsert({
        where: { lotId_userId: { lotId: lot.id, userId: reviewers[r].id } },
        update: {},
        create: {
          lotId: lot.id,
          userId: reviewers[r].id,
          rating: 4 + ((i + r) % 2),
          comment: COMMENTS[(i + r) % COMMENTS.length],
        },
      });
    }

    added++;
  }

  const counts = await prisma.parkingLot.groupBy({ by: ['city'], _count: { _all: true }, orderBy: { city: 'asc' } });
  console.log(`Added ${added} new parking lots! Totals by city:`);
  for (const c of counts) {
    console.log(`  - ${c.city}: ${c._count._all}`);
  }
}

main()
  .catch((err) => {
    console.error('Multi-city seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
