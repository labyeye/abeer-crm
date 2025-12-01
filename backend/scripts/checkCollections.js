require('dotenv').config();
const mongoose = require('mongoose');

const checkCollections = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    console.log('\n🔗 Connected to:', process.env.MONGO_URI);
    console.log('📊 Database:', mongoose.connection.db.databaseName);
    
    const collections = await mongoose.connection.db.listCollections().toArray();
    console.log('\n📁 Collections in database:');
    collections.forEach(col => {
      console.log(`  - ${col.name}`);
    });

    // Try to query staffs collection directly
    console.log('\n👥 Querying staffs collection directly:');
    const staffsCollection = mongoose.connection.db.collection('staffs');
    const staffCount = await staffsCollection.countDocuments();
    console.log(`Total documents in staffs: ${staffCount}`);
    
    if (staffCount > 0) {
      const sampleStaff = await staffsCollection.find().limit(3).toArray();
      console.log('\nSample staff records:');
      sampleStaff.forEach((s, i) => {
        console.log(`\n  ${i + 1}. ${s.name}`);
        console.log(`     Branch: ${s.branch}`);
        console.log(`     User: ${s.user}`);
        console.log(`     IsDeleted: ${s.isDeleted}`);
      });
    }

    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
};

checkCollections();
