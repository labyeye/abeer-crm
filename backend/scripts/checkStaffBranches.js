require('dotenv').config();
const mongoose = require('mongoose');
const Staff = require('../models/Staff');
const Branch = require('../models/Branch');

const checkStaffBranches = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });

    console.log('\n🔍 CHECKING ALL BRANCHES:\n');
    const branches = await Branch.find();
    console.log('Total branches:', branches.length);
    branches.forEach(branch => {
      console.log(`  - ${branch.name} (ID: ${branch._id})`);
    });

    console.log('\n👥 CHECKING ALL STAFF:\n');
    const allStaff = await Staff.find({ isDeleted: false })
      .populate('branch', 'name code')
      .populate('user', 'name');
    
    console.log('Total active staff:', allStaff.length);
    
    if (allStaff.length === 0) {
      console.log('⚠️  NO STAFF FOUND IN DATABASE');
    } else {
      console.log('\nStaff by branch:');
      const staffByBranch = {};
      
      allStaff.forEach(staff => {
        const branchId = staff.branch?._id?.toString() || 'NO_BRANCH';
        const branchName = staff.branch?.name || 'NO BRANCH';
        
        if (!staffByBranch[branchId]) {
          staffByBranch[branchId] = {
            name: branchName,
            staff: []
          };
        }
        
        staffByBranch[branchId].staff.push({
          name: staff.user?.name || staff.name || 'N/A',
          id: staff._id,
          branchIdValue: staff.branch
        });
      });
      
      Object.entries(staffByBranch).forEach(([branchId, data]) => {
        console.log(`\n  Branch: ${data.name} (ID: ${branchId})`);
        console.log(`  Staff count: ${data.staff.length}`);
        data.staff.forEach(s => {
          console.log(`    - ${s.name} (Staff ID: ${s.id})`);
        });
      });
    }

    console.log('\n✅ Done checking staff and branches\n');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
};

checkStaffBranches();
