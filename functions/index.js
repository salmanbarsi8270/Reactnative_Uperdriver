const functions = require("firebase-functions");
const admin = require("firebase-admin");
admin.initializeApp();

exports.notifyDriver = functions.firestore
  .document("rides/{rideId}")
  .onCreate(async (snap, context) => {
    const ride = snap.data();

    if (!ride.driverFcmToken) return console.log("⚠️ No FCM token for driver");

    const message = {
      driverFcmToken: ride.driverFcmToken,
      notification: {
        title: "🚘 New Ride Request!",
        body: `Pickup: ${ride.pickup?.address || "Unknown"} | Fare: ₹${ride.fare}`,
      },
      data: {
        rideId: context.params.rideId,
        action: "view_ride",
      },
    };

    try {
      const res = await admin.messaging().send(message);
      console.log("✅ Notification sent to driver:", res);
    } catch (err) {
      console.error("❌ Error sending message:", err);
    }
  });
