const express = require('express');
const router = express.Router();
const authMiddleware = require('../middlewares/auth.middleware');
const mapController = require('../controllers/map.controller');
const { query } = require('express-validator');
const { mapsLimiter } = require('../middlewares/rateLimit.middleware');

router.get('/get-coordinates',
    mapsLimiter,
    authMiddleware.authUser,
    query('address').isString().isLength({ min: 2 }),
    mapController.getCoordinates
);

router.get('/get-distance-time',
    mapsLimiter,
    query('origin').isString().isLength({ min: 2 }),
    query('destination').isString().isLength({ min: 2 }),
    authMiddleware.authUser,
    mapController.getDistanceTime
)

router.get('/get-route-steps',
    mapsLimiter,
    query('origin').isString().isLength({ min: 2 }),
    query('destination').isString().isLength({ min: 2 }),
    authMiddleware.authAny,
    mapController.getRouteSteps
)

router.get('/reverse-geocode',
    mapsLimiter,
    query('lat').isFloat({ min: -90, max: 90 }),
    query('lng').isFloat({ min: -180, max: 180 }),
    authMiddleware.authAny,
    mapController.reverseGeocode
)

router.get('/get-suggestions',
    mapsLimiter,
    query('input').isString().isLength({ min: 2 }),
    authMiddleware.authAny,
    mapController.getAutoCompleteSuggestions
)

router.get('/demand',
    mapsLimiter,
    authMiddleware.authDriver,
    mapController.getDemandHeatmap
)



module.exports = router;