/**
 * Migration script to fix role inconsistencies between User and Staff documents
 * 
 * Issue: When staff members are promoted to administrative roles (chairman, admin, etc.),
 * the User document's role field may not be updated, causing the fixed expenses
 * data to be filtered inconsistently.
 * 
 * This script:
 * 1. Finds all Staff documents with additionalRoles containing administrative roles
 * 2. Checks if their linked User document has the matching role
 * 3. Updates User documents to have the correct role
 * 4. Clears branch field for company-wide roles (chairman, company_admin)
 * 5. Validates data consistency before and after
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const Staff = require('../models/Staff');
const FixedExpense = require('../models/FixedExpense');

// Color output for better readability
const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m'
};

function log(color, message) {
  console.log(`${color}${message}${colors.reset}`);
}

async function fixRoleInconsistencies() {
  const dbUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/abeer-crm';
  
  try {
    log(colors.cyan, '🔍 Connecting to MongoDB...');
    await mongoose.connect(dbUri);
    log(colors.green, '✅ Connected to MongoDB');

    // Find all staff with administrative roles
    const staffWithAdminRoles = await Staff.find({
      additionalRoles: { $exists: true, $ne: [] }
    }).populate('user').exec();

    log(colors.cyan, `\n📊 Found ${staffWithAdminRoles.length} staff members with administrative roles`);

    let updateCount = 0;
    let issueCount = 0;

    for (const staff of staffWithAdminRoles) {
      if (!staff.user) {
        log(colors.red, `⚠️  Staff ${staff._id} (${staff.name}) has no linked User document`);
        issueCount++;
        continue;
      }

      const user = staff.user;
      const additionalRoles = Array.isArray(staff.additionalRoles)
        ? staff.additionalRoles.map(r => String(r || '').toLowerCase())
        : [];

      if (additionalRoles.length === 0) continue;

      // Determine what the user's role should be
      let targetRole = user.role;
      let requiresUpdate = false;

      // Priority: if chairman is in additional roles, promote to chairman
      if (additionalRoles.includes('chairman')) {
        if (user.role !== 'chairman') {
          targetRole = 'chairman';
          requiresUpdate = true;
        }
      } else if (additionalRoles.includes('company_admin')) {
        if (user.role !== 'company_admin') {
          targetRole = 'company_admin';
          requiresUpdate = true;
        }
      } else if (additionalRoles.length > 0) {
        const firstAdminRole = additionalRoles[0];
        if (user.role !== firstAdminRole && firstAdminRole !== 'staff') {
          targetRole = firstAdminRole;
          requiresUpdate = true;
        }
      }

      if (requiresUpdate) {
        log(colors.yellow, `\n🔄 Updating User ${user._id} (${user.name})`);
        log(colors.yellow, `   Old role: ${user.role} → New role: ${targetRole}`);
        
        user.role = targetRole;

        // Clear branch for company-wide roles
        if (['chairman', 'company_admin'].includes(targetRole)) {
          if (user.branch) {
            log(colors.yellow, `   Clearing branch for ${targetRole} (was: ${user.branch})`);
            user.branch = null;
          }
        }

        await user.save();
        log(colors.green, `✅ User ${user._id} updated successfully`);
        updateCount++;

        // Show before/after fixed expense data
        const staffBranch = staff.branch;
        if (staffBranch) {
          const staffBranchExpenses = await FixedExpense.countDocuments({
            branch: staffBranch,
            isActive: true
          });
          const allExpenses = await FixedExpense.countDocuments({
            isActive: true
          });

          log(colors.cyan, `   📊 Fixed Expenses - Staff branch: ${staffBranchExpenses}, Total: ${allExpenses}`);
        }
      } else {
        log(colors.green, `✓ User ${user._id} (${user.name}) already has correct role: ${user.role}`);
      }
    }

    // Summary
    log(colors.cyan, '\n' + '='.repeat(60));
    log(colors.cyan, '📋 MIGRATION SUMMARY');
    log(colors.cyan, '='.repeat(60));
    log(colors.green, `✅ Updated: ${updateCount} user(s)`);
    log(colors.yellow, `⚠️  Issues: ${issueCount}`);
    log(colors.green, `✓ Staff with admin roles: ${staffWithAdminRoles.length}`);

    // Validation
    log(colors.cyan, '\n🔍 Running validation...');
    const inconsistencies = await Staff.aggregate([
      {
        $match: {
          additionalRoles: { $exists: true, $ne: [] }
        }
      },
      {
        $lookup: {
          from: 'users',
          localField: 'user',
          foreignField: '_id',
          as: 'userDoc'
        }
      },
      {
        $unwind: '$userDoc'
      },
      {
        $match: {
          $expr: {
            $and: [
              { $ne: ['$userDoc.role', 'chairman'] },
              { $ne: ['$userDoc.role', 'company_admin'] },
              { $ne: ['$userDoc.role', 'admin'] }
            ]
          }
        }
      }
    ]);

    if (inconsistencies.length > 0) {
      log(colors.red, `⚠️  Found ${inconsistencies.length} remaining inconsistencies:`);
      inconsistencies.forEach(staff => {
        log(colors.red, `   - Staff ${staff._id}: User role = ${staff.userDoc.role}, Additional roles = ${staff.additionalRoles.join(', ')}`);
      });
    } else {
      log(colors.green, '✅ No inconsistencies found - all roles are in sync!');
    }

    log(colors.cyan, '\n✨ Migration completed!');
    process.exit(0);

  } catch (error) {
    log(colors.red, `❌ Error: ${error.message}`);
    console.error(error);
    process.exit(1);
  }
}

// Run migration
if (require.main === module) {
  fixRoleInconsistencies();
}

module.exports = fixRoleInconsistencies;
