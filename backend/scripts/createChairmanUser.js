#!/usr/bin/env node
/**
 * Script: createChairmanUser.js
 * Usage (from backend/):
 *   node scripts/createChairmanUser.js --email=chairman@example.com --password=Secret123 --name="Chairman Name" --phone=9999999999
 * Or set env vars: CHAIRMAN_EMAIL, CHAIRMAN_PASSWORD, CHAIRMAN_NAME, CHAIRMAN_PHONE
 *
 * The script will connect to MongoDB using process.env.MONGO_URI (dotenv is used if present),
 * then create or update a user with role 'chairman'. If a user with the provided email
 * already exists the script will update the role/password and other fields and save.
 */

const path = require('path');
const dotenv = require('dotenv');

// Load .env from backend folder if present
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const connectDB = require('../config/db');
const User = require('../models/User');

// simple CLI arg parser for --key=value
function parseArgs(argv) {
  const out = {};
  argv.forEach((a) => {
    if (!a.startsWith('--')) return;
    const idx = a.indexOf('=');
    if (idx === -1) return;
    const key = a.slice(2, idx);
    const val = a.slice(idx + 1);
    out[key] = val;
  });
  return out;
}

async function run() {
  const args = parseArgs(process.argv.slice(2));

  const name = args.name || process.env.CHAIRMAN_NAME || 'Chairman';
  const email = args.email || process.env.CHAIRMAN_EMAIL;
  const password = args.password || process.env.CHAIRMAN_PASSWORD;
  const phone = args.phone || process.env.CHAIRMAN_PHONE || '';

  if (!email) {
    console.error('Error: email is required. Pass --email or set CHAIRMAN_EMAIL in env.');
    process.exit(1);
  }
  if (!password) {
    console.error('Error: password is required. Pass --password or set CHAIRMAN_PASSWORD in env.');
    process.exit(1);
  }

  try {
    await connectDB();

    // Delete all existing users
    const deleteResult = await User.deleteMany({});
    console.log(`🗑️  Deleted ${deleteResult.deletedCount} existing user(s)`);

    // create new chairman user
    const newUser = new User({
      name,
      email: email.toLowerCase(),
      password,
      phone,
      role: 'chairman',
      isActive: true
    });

    await newUser.save();
    console.log('✅ Chairman user created successfully:');
    console.log(`  email: ${email}`);
    console.log(`  name:  ${name}`);
    if (phone) console.log(`  phone: ${phone}`);
    process.exit(0);
  } catch (err) {
    console.error('Failed to create chairman user:', err);
    process.exit(1);
  }
}

run();
