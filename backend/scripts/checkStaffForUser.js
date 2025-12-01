require('dotenv').config();
const mongoose = require('mongoose');

const checkStaffForUser = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    const staffCollection = mongoose.connection.db.collection('staffs');
    
    // Find staff with user ID 68fb71d8cd7118c1ec1d1254 (Labh Chandra Bothra)
    console.log('\n🔍 Looking for staff with user ID: 68fb71d8cd7118c1ec1d1254');
    const staff = await staffCollection.findOne({ 
      user: new mongoose.Types.ObjectId('68fb71d8cd7118c1ec1d1254')
    });
    
    if (staff) {
      console.log('\n✅ Staff record found:');
      console.log(`   Staff _id: ${staff._id}`);
      console.log(`   User: ${staff.user}`);
      console.log(`   Name: ${staff.name}`);
      console.log(`   Branch: ${staff.branch}`);
    } else {
      console.log('\n❌ No staff record found for this user');
    }

    // Now check the booking assignment
    console.log('\n📋 Checking booking assignment:');
    const bookingCollection = mongoose.connection.db.collection('bookings');
    const booking = await bookingCollection.findOne({ 
      bookingNumber: 'AMP/2025-2026/00044'
    });
    
    if (booking && booking.functionDetailsList) {
      console.log(`\n   Booking has ${booking.functionDetailsList.length} function details`);
      booking.functionDetailsList.forEach((fd, i) => {
        console.log(`   Function ${i + 1} assignedStaff: ${JSON.stringify(fd.assignedStaff)}`);
        if (fd.assignedStaff && fd.assignedStaff.length > 0) {
          fd.assignedStaff.forEach(staffId => {
            console.log(`      Staff ID type: ${typeof staffId}`);
            console.log(`      Staff ID value: ${staffId}`);
            if (staff) {
              console.log(`      Matches staff._id? ${staffId.toString() === staff._id.toString()}`);
            }
          });
        }
      });
    }

    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
};

checkStaffForUser();
