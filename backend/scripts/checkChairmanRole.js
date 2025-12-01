// Script to check chairman user role in database
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

const checkChairmanRole = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ Connected to MongoDB');

    // Find all users with chairman role
    const chairmen = await User.find({ role: 'chairman' });
    console.log('\n📊 Users with chairman role:', chairmen.length);
    
    if (chairmen.length === 0) {
      console.log('⚠️ No chairman users found!');
      console.log('\nSearching for all users...');
      const allUsers = await User.find({}, 'name email role');
      console.log('\n👥 All users in database:');
      allUsers.forEach(u => {
        console.log(`  - ${u.name} (${u.email}): ${u.role}`);
      });
    } else {
      chairmen.forEach(chairman => {
        console.log('\n👑 Chairman User:');
        console.log(`  Name: ${chairman.name}`);
        console.log(`  Email: ${chairman.email}`);
        console.log(`  Role: ${chairman.role}`);
        console.log(`  Branch ID: ${chairman.branch || 'None'}`);
        console.log(`  Company: ${chairman.company || 'None'}`);
      });
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
};

checkChairmanRole();
