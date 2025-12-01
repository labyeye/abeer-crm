require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

const checkUsers = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    console.log('\n👤 CHECKING ALL USERS:\n');
    const users = await User.find();
    
    console.log('Total users:', users.length);
    
    users.forEach(user => {
      console.log(`\n  Name: ${user.name}`);
      console.log(`  Email: ${user.email}`);
      console.log(`  Role: ${user.role}`);
      console.log(`  Branch ID: ${user.branchId || 'NO BRANCH'}`);
      console.log(`  User ID: ${user._id}`);
    });

    console.log('\n✅ Done checking users\n');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
};

checkUsers();
