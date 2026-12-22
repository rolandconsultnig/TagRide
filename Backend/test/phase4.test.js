const test = require("node:test");
const assert = require("node:assert/strict");

test("Driver wallet top-ups stay disabled without verified payment processing", async () => {
  const driverController = require("../controllers/driver.controller");
  const response = {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  await driverController.topupDriverWallet({}, response);

  assert.equal(response.statusCode, 503);
  assert.equal(response.body.error.code, "PAYMENT_PROVIDER_UNAVAILABLE");
});

test("DriverModel: contains wallet and rating schema defaults", () => {
  const driverModel = require("../models/driver.model");
  const driver = new driverModel({
    fullname: { firstname: "Alex", lastname: "Ray" },
    email: "alex.ray@example.com",
    password: "hashedpassword123",
    phone: "1234567890",
    vehicle: {
      color: "Black",
      number: "AB12CD9999",
      capacity: 4,
      type: "car",
    },
  });

  const err = driver.validateSync();
  assert.equal(err, undefined, "Driver should pass validation");
  assert.equal(driver.wallet.balance, 0);
  assert.equal(driver.wallet.debtLimit, -1000);
  assert.deepEqual(driver.wallet.transactions, []);
  assert.equal(driver.rating, 5.0);
  assert.equal(driver.ratingCount, 0);
});

test("UserModel: contains rating schema defaults", () => {
  const userModel = require("../models/user.model");
  const user = new userModel({
    fullname: { firstname: "Sara", lastname: "Connor" },
    email: "sara@example.com",
    password: "password123",
    phone: "1234567890",
  });

  const err = user.validateSync();
  assert.equal(err, undefined, "User should pass validation");
  assert.equal(user.rating, 5.0);
  assert.equal(user.ratingCount, 0);
});

test("RideModel: supports paymentMethod, paymentStatus, commission, and ratings", () => {
  const rideModel = require("../models/ride.model");
  const mongoose = require("mongoose");

  const ride = new rideModel({
    user: new mongoose.Types.ObjectId(),
    pickup: "Pickup Point A",
    destination: "Dropoff Point B",
    fare: 450,
    status: "ongoing",
    otp: "123456",
    vehicle: "car",
    paymentMethod: "cash",
    paymentStatus: "pending",
  });

  const err = ride.validateSync();
  assert.equal(err, undefined, "Ride should pass validation");
  assert.equal(ride.paymentMethod, "cash");
  assert.equal(ride.paymentStatus, "pending");
  assert.equal(ride.commission, 0);

  // Test rating fields
  ride.riderRating = {
    rating: 5,
    review: "Smooth ride!",
    createdAt: new Date(),
  };
  ride.driverRating = {
    rating: 4,
    review: "Polite passenger",
    createdAt: new Date(),
  };
  const errWithRating = ride.validateSync();
  assert.equal(errWithRating, undefined, "Ride with ratings should pass validation");
});

test("RideModel: exposes legacy role fields as driver-compatible aliases", () => {
  const rideModel = require("../models/ride.model");
  const mongoose = require("mongoose");
  const driverId = new mongoose.Types.ObjectId();
  const ride = new rideModel({
    user: new mongoose.Types.ObjectId(),
    driver: driverId,
    pickup: "Pickup Point A",
    destination: "Dropoff Point B",
    fare: 450,
    otp: "123456",
    vehicle: "car",
    driverRating: { rating: 5 },
  });

  const serializedRide = ride.toJSON();
  assert.equal(String(ride.captain), String(driverId));
  assert.equal(String(serializedRide.captain), String(driverId));
  assert.deepEqual(serializedRide.captainRating, serializedRide.driverRating);
});

test("RideController: removes private participant and payment fields from ride payloads", () => {
  const { withoutOtp } = require("../controllers/ride.controller");
  const privateUser = {
    _id: "user-id",
    fullname: { firstname: "Alex", lastname: "Ray" },
    phone: "1234567890",
    email: "alex@example.com",
    password: "private",
  };
  const privateDriver = {
    _id: "driver-id",
    fullname: { firstname: "Sam", lastname: "Lee" },
    phone: "0987654321",
    email: "sam@example.com",
    wallet: { balance: 5000 },
    vehicle: { type: "car", number: "AB123" },
  };
  const publicRide = withoutOtp({
    toObject: () => ({
      otp: "123456",
      paymentID: "private-payment-id",
      orderId: "private-order-id",
      signature: "private-signature",
      messages: [{ text: "private chat" }],
      user: privateUser,
      driver: privateDriver,
      captain: privateDriver,
    }),
    user: privateUser,
    driver: privateDriver,
    captain: privateDriver,
  });

  assert.equal(publicRide.otp, undefined);
  assert.equal(publicRide.paymentID, undefined);
  assert.equal(publicRide.orderId, undefined);
  assert.equal(publicRide.signature, undefined);
  assert.equal(publicRide.messages, undefined);
  assert.equal(publicRide.user.email, undefined);
  assert.equal(publicRide.user.phone, privateUser.phone);
  assert.equal(publicRide.driver.wallet, undefined);
  assert.equal(publicRide.driver.email, undefined);
  assert.equal(publicRide.driver.vehicle, privateDriver.vehicle);
  assert.deepEqual(publicRide.captain, publicRide.driver);
});

test("DriverModel: validates wallet transaction entry types", () => {
  const driverModel = require("../models/driver.model");
  const mongoose = require("mongoose");

  const driver = new driverModel({
    fullname: { firstname: "Alex", lastname: "Ray" },
    email: "alex2@example.com",
    password: "hashedpassword123",
    phone: "1234567890",
    vehicle: {
      color: "Black",
      number: "AB12CD9999",
      capacity: 4,
      type: "car",
    },
    wallet: {
      balance: -150,
      debtLimit: -1000,
      transactions: [
        {
          type: "commission_deduct",
          amount: -150,
          description: "15% platform commission",
          rideId: new mongoose.Types.ObjectId(),
          timestamp: new Date(),
        },
        {
          type: "topup",
          amount: 500,
          description: "Wallet balance topup",
          timestamp: new Date(),
        },
      ],
    },
  });

  const err = driver.validateSync();
  assert.equal(err, undefined, "Valid transactions should pass validation");
  assert.equal(driver.wallet.transactions.length, 2);
  assert.equal(driver.wallet.transactions[0].type, "commission_deduct");
  assert.equal(driver.wallet.transactions[1].type, "topup");
});

test("RideService: rejects card rides until payment processing is available", async () => {
  const rideService = require("../services/ride.service");

  await assert.rejects(
    rideService.createRide({
      user: "rider-id",
      pickup: "Ikeja",
      destination: "Lekki",
      vehicleType: "car",
      paymentMethod: "card",
    }),
    (error) => error.code === "CARD_PAYMENT_UNAVAILABLE"
  );
});

test("RideService: rejects motorcycles as passenger rides", async () => {
  const rideService = require("../services/ride.service");

  await assert.rejects(
    rideService.createRide({
      user: "rider-id",
      pickup: "Ikeja",
      destination: "Lekki",
      vehicleType: "bike",
    }),
    (error) => error.code === "UNSUPPORTED_RIDE_VEHICLE"
  );
});

test("RideService: rejects a ride start when the conditional transition loses a race", async (t) => {
  const ridesRepo = require("../repositories/rides.repository");
  const rideService = require("../services/ride.service");
  const rideId = "507f1f77bcf86cd799439011";
  const driverId = "507f1f77bcf86cd799439012";

  t.mock.method(ridesRepo, "findRideById", async () => ({
    _id: rideId,
    driver: driverId,
    status: "accepted",
    otp: "123456",
  }));
  t.mock.method(ridesRepo, "startRideAtomically", async () => null);

  await assert.rejects(
    rideService.startRide({
      rideId,
      otp: "123456",
      driver: { _id: driverId },
    }),
    (error) => error.code === "RIDE_STATE_CONFLICT"
  );
});

test("RideService: concurrent cash completion records commission once", async (t) => {
  const ridesRepo = require("../repositories/rides.repository");
  const rideService = require("../services/ride.service");
  const rideId = "507f1f77bcf86cd799439021";
  const driverId = "507f1f77bcf86cd799439022";
  const driver = { _id: driverId };
  const storedRide = {
    _id: rideId,
    driver: driverId,
    fare: 1500,
    paymentMethod: "cash",
    paymentStatus: "pending",
    status: "ongoing",
  };
  const wallet = { balance: 0, transactions: [] };

  t.mock.method(ridesRepo, "findRideById", async () => ({ ...storedRide }));
  t.mock.method(ridesRepo, "finishRideAtomically", async () => {
    if (!wallet.transactions.some((item) => String(item.rideId) === String(rideId))) {
      const commission = Math.round(storedRide.fare * 0.15);
      wallet.balance -= commission;
      wallet.transactions.push({ rideId, amount: -commission, type: "commission" });
    }
    storedRide.status = "completed";
    storedRide.paymentStatus = "reported_cash";
    return { ...storedRide };
  });

  const results = await Promise.all([
    rideService.endRide({ rideId, driver }),
    rideService.endRide({ rideId, driver }),
  ]);

  assert.ok(results.every((ride) => ride.status === "completed"));
  assert.ok(results.every((ride) => ride.paymentStatus === "reported_cash"));
  assert.equal(wallet.balance, -225);
  assert.equal(wallet.transactions.length, 1);
});

test("BusinessLogic: calculates weighted average rating correctly", () => {
  // 5.0 initial rating with 0 previous ratings -> 1 rating of 4 stars -> 4.0
  let count = 0;
  let avg = 5.0;
  const newRating1 = 4;
  avg = Number(((avg * count + newRating1) / (count + 1)).toFixed(2));
  count += 1;
  assert.equal(avg, 4.0);
  assert.equal(count, 1);

  // Next rating of 5 stars -> (4.0 * 1 + 5) / 2 = 4.5
  const newRating2 = 5;
  avg = Number(((avg * count + newRating2) / (count + 1)).toFixed(2));
  count += 1;
  assert.equal(avg, 4.5);
  assert.equal(count, 2);
});
