import { Router } from 'express';
import {
  adminBookingsQuerySchema,
  applyCouponSchema,
  confirmBookingSchema,
  createBookingSchema,
  createLotSchema,
  createReviewSchema,
  createSlotSchema,
  extendBookingSchema,
  forgotPasswordSchema,
  joinWaitlistSchema,
  loginSchema,
  parkingSearchSchema,
  qrCheckInSchema,
  registerSchema,
  resetPasswordSchema,
  updateLotSchema,
  updateProfileSchema,
  updateSlotSchema,
} from '@parkx/shared';
import * as authController from '../controllers/authController.js';
import * as parkingController from '../controllers/parkingController.js';
import * as bookingController from '../controllers/bookingController.js';
import * as featureController from '../controllers/featureController.js';
import { authenticate, optionalAuth, requireRole } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const apiRouter = Router();

// Health
apiRouter.get('/health', asyncHandler(featureController.health));

// Auth
const authRouter = Router();
authRouter.post('/register', authRateLimiter, validateBody(registerSchema), asyncHandler(authController.register));
authRouter.post('/login', authRateLimiter, validateBody(loginSchema), asyncHandler(authController.login));
authRouter.post('/refresh', authRateLimiter, asyncHandler(authController.refresh));
authRouter.post('/logout', optionalAuth, asyncHandler(authController.logout));
authRouter.get('/me', authenticate, asyncHandler(authController.me));
authRouter.patch('/me', authenticate, validateBody(updateProfileSchema), asyncHandler(authController.updateProfile));
authRouter.post('/forgot-password', authRateLimiter, validateBody(forgotPasswordSchema), asyncHandler(authController.forgotPassword));
authRouter.post('/reset-password', authRateLimiter, validateBody(resetPasswordSchema), asyncHandler(authController.resetPassword));
apiRouter.use('/auth', authRouter);

// Parking discovery
const parkingRouter = Router();
parkingRouter.get('/stats', asyncHandler(parkingController.getStats));
parkingRouter.get('/cities', asyncHandler(parkingController.getCities));
parkingRouter.get('/areas', asyncHandler(parkingController.getPopularAreas));
parkingRouter.get('/geocode', asyncHandler(parkingController.geocode));
parkingRouter.get('/', optionalAuth, validateQuery(parkingSearchSchema), asyncHandler(parkingController.searchLots));
parkingRouter.get('/:id', asyncHandler(parkingController.getLotById));
apiRouter.use('/parking', parkingRouter);

// Bookings
const bookingRouter = Router();
bookingRouter.get('/price-preview', asyncHandler(bookingController.previewPrice));
bookingRouter.get('/coupons', asyncHandler(bookingController.listCoupons));
bookingRouter.post('/apply-coupon', validateBody(applyCouponSchema), asyncHandler(bookingController.applyCoupon));
bookingRouter.get('/me', authenticate, asyncHandler(bookingController.myBookings));
bookingRouter.post('/', authenticate, validateBody(createBookingSchema), asyncHandler(bookingController.create));
bookingRouter.post('/check-in', authenticate, validateBody(qrCheckInSchema), asyncHandler(bookingController.checkIn));
bookingRouter.get('/:id', authenticate, asyncHandler(bookingController.getById));
bookingRouter.post('/:id/confirm', authenticate, validateBody(confirmBookingSchema), asyncHandler(bookingController.confirm));
bookingRouter.post('/:id/check-out', authenticate, asyncHandler(bookingController.checkOut));
bookingRouter.post('/:id/extend', authenticate, validateBody(extendBookingSchema), asyncHandler(bookingController.extend));
bookingRouter.post('/:id/cancel', authenticate, asyncHandler(bookingController.cancel));
apiRouter.use('/bookings', bookingRouter);

// Reviews
apiRouter.post('/reviews', authenticate, validateBody(createReviewSchema), asyncHandler(featureController.createOrUpdateReview));

// Notifications
apiRouter.get('/notifications', authenticate, asyncHandler(featureController.listNotifications));
apiRouter.patch('/notifications/read-all', authenticate, asyncHandler(featureController.readAllNotifications));
apiRouter.patch('/notifications/:id/read', authenticate, asyncHandler(featureController.readNotification));

// Waitlist
apiRouter.get('/waitlist/me', authenticate, asyncHandler(featureController.myWaitlist));
apiRouter.post('/waitlist', authenticate, validateBody(joinWaitlistSchema), asyncHandler(featureController.joinWaitlist));
apiRouter.delete('/waitlist/:id', authenticate, asyncHandler(featureController.cancelWaitlist));

// Favorites
apiRouter.get('/favorites', authenticate, asyncHandler(featureController.listFavorites));
apiRouter.post('/favorites/:lotId', authenticate, asyncHandler(featureController.addFavorite));
apiRouter.delete('/favorites/:lotId', authenticate, asyncHandler(featureController.removeFavorite));

// Admin / Multi-tenant Lot Owner Console
const adminRouter = Router();
adminRouter.use(authenticate, requireRole('ADMIN', 'OWNER'));
adminRouter.get('/overview', asyncHandler(featureController.adminOverview));
adminRouter.get('/bookings', validateQuery(adminBookingsQuerySchema), asyncHandler(featureController.adminBookings));
adminRouter.get('/bookings/export', asyncHandler(featureController.exportBookingsCsv));
adminRouter.post('/workers/expiry', requireRole('ADMIN'), asyncHandler(featureController.runExpiryNow));
adminRouter.get('/lots', validateQuery(parkingSearchSchema), asyncHandler(parkingController.adminListLots));
adminRouter.post('/lots', validateBody(createLotSchema), asyncHandler(parkingController.createLot));
adminRouter.patch('/lots/:id', validateBody(updateLotSchema), asyncHandler(parkingController.updateLot));
adminRouter.delete('/lots/:id', asyncHandler(parkingController.deleteLot));
adminRouter.post('/lots/:lotId/slots', validateBody(createSlotSchema), asyncHandler(parkingController.createSlot));
adminRouter.patch('/slots/:slotId', validateBody(updateSlotSchema), asyncHandler(parkingController.updateSlot));
adminRouter.delete('/slots/:slotId', asyncHandler(parkingController.deleteSlot));
apiRouter.use('/admin', adminRouter);
