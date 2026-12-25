const express = require('express');
const router = express.Router();
const { body, query, param } = require('express-validator');
const rideController = require('../controllers/ride.controller');
const authMiddleware = require('../middlewares/auth.middleware');
const {
    createRideLimiter,
    fareLimiter,
    otpLimiter,
} = require('../middlewares/rateLimit.middleware');

router.get('/chat-details/:id',
    authMiddleware.authAny,
    authMiddleware.requireVerifiedEmail,
    param('id').isMongoId().withMessage('Invalid ride id'),
    rideController.chatDetails
)

router.post('/chat-message',
    authMiddleware.authAny,
    authMiddleware.requireVerifiedEmail,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    body('msg').isString().trim().isLength({ min: 1, max: 1000 }).withMessage('Message is required'),
    rideController.sendChatMessage
)

router.post('/create',
    createRideLimiter,
    authMiddleware.authUser,
    authMiddleware.requireVerifiedEmail,
    body('pickup').isString().isLength({ min: 2 }).withMessage('Invalid pickup address'),
    body('pickupLat').optional({ nullable: true }).isFloat({ min: -90, max: 90 }),
    body('pickupLng').optional({ nullable: true }).isFloat({ min: -180, max: 180 }),
    body('destination').isString().isLength({ min: 2 }).withMessage('Invalid destination address'),
    body('vehicleType').isString().isIn([ 'auto', 'car' ]).withMessage('Passenger rides support car and auto only'),
    body('paymentMethod').optional().custom((value) => {
        if (value === 'cash' || value === 'pay_later') return true;
        if (process.env.PAYSTACK_SECRET_KEY && ['card', 'bank_transfer', 'ussd', 'wallet'].includes(value)) return true;
        throw new Error('Only cash and verified Ride-Now-Pay-Later payments are currently available');
    }),
    body('promoCode').optional().isString().isLength({ max: 40 }),
    body('scheduledAt').optional().isISO8601().withMessage('scheduledAt must be an ISO-8601 timestamp'),
    rideController.createRide
)

router.get('/get-fare',
    fareLimiter,
    authMiddleware.authUser,
    authMiddleware.requireVerifiedEmail,
    query('pickup').isString().isLength({ min: 2 }).withMessage('Invalid pickup address'),
    query('destination').isString().isLength({ min: 2 }).withMessage('Invalid destination address'),
    rideController.getFare
)

router.post('/confirm',
    authMiddleware.authDriver,
    authMiddleware.requireVerifiedEmail,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    rideController.confirmRide
)

router.get('/pending',
    authMiddleware.authDriver,
    authMiddleware.requireVerifiedEmail,
    rideController.listPendingRides
)

router.post('/decline',
    authMiddleware.authDriver,
    authMiddleware.requireVerifiedEmail,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    rideController.declineRide
)

router.post('/long-pickup-response',
    authMiddleware.authUser,
    authMiddleware.requireVerifiedEmail,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    body('accept').isBoolean().withMessage('accept must be true or false'),
    rideController.respondLongPickupFee
)

router.post('/arrived',
    authMiddleware.authDriver,
    authMiddleware.requireVerifiedEmail,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    rideController.markArrived
)

router.post('/driver-cancel',
    authMiddleware.authDriver,
    authMiddleware.requireVerifiedEmail,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    body('reason').optional().isString().isLength({ max: 200 }),
    rideController.driverCancelRide
)


router.post('/cancel',
    authMiddleware.authUser,
    authMiddleware.requireVerifiedEmail,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    rideController.cancelRide
)


router.post('/start-ride',
    otpLimiter,
    authMiddleware.authDriver,
    authMiddleware.requireVerifiedEmail,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    body('otp').isString().isLength({ min: 6, max: 6 }).withMessage('Invalid OTP'),
    rideController.startRide
)

router.post('/end-ride',
    authMiddleware.authDriver,
    authMiddleware.requireVerifiedEmail,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    rideController.endRide
)

router.post('/rate',
    authMiddleware.authAny,
    authMiddleware.requireVerifiedEmail,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('review').optional().isString(),
    rideController.rateRide
)

router.post('/sos',
    authMiddleware.authAny,
    authMiddleware.requireVerifiedEmail,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    rideController.triggerSos
)

router.post('/share',
    authMiddleware.authAny,
    authMiddleware.requireVerifiedEmail,
    body('rideId').isMongoId().withMessage('Invalid ride id'),
    rideController.createShareLink
)

router.get('/share/:token',
    rideController.getSharedTrip
)

module.exports = router;