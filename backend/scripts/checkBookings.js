require("dotenv").config();
const mongoose = require("mongoose");

const checkBookings = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log("\n📋 CHECKING BOOKINGS:\n");

    const bookingsCollection = mongoose.connection.db.collection("bookings");
    const totalBookings = await bookingsCollection.countDocuments();
    console.log("Total bookings in database:", totalBookings);

    if (totalBookings > 0) {
      const sampleBookings = await bookingsCollection.find().limit(3).toArray();
      console.log("\nSample booking records:");
      sampleBookings.forEach((b, i) => {
        console.log(`\n${i + 1}. Booking #${b.bookingNumber || b._id}`);
        console.log(`   Client: ${b.client}`);
        console.log(`   isDeleted: ${b.isDeleted}`);
        console.log(`   assignedStaff: ${JSON.stringify(b.assignedStaff)}`);
        console.log(`   staffAssignment: ${JSON.stringify(b.staffAssignment)}`);
        console.log(
          `   functionDetailsList length: ${b.functionDetailsList?.length || 0}`,
        );
        if (b.functionDetailsList && b.functionDetailsList.length > 0) {
          console.log(
            `   First function detail assignedStaff: ${JSON.stringify(b.functionDetailsList[0].assignedStaff)}`,
          );
        }
      });

      const withIsDeleted = await bookingsCollection.countDocuments({
        isDeleted: { $exists: true },
      });
      const withoutIsDeleted = await bookingsCollection.countDocuments({
        isDeleted: { $exists: false },
      });
      console.log(`\n📊 Statistics:`);
      console.log(`   Bookings WITH isDeleted field: ${withIsDeleted}`);
      console.log(`   Bookings WITHOUT isDeleted field: ${withoutIsDeleted}`);
    }

    process.exit(0);
  } catch (err) {
    console.error("❌ Error:", err.message);
    process.exit(1);
  }
};

checkBookings();
