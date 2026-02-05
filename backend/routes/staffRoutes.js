const express = require('express');
const router = express.Router();
const {
  getAllStaff,
  getStaff,
  createStaff,
  updateStaff,
  deleteStaff,
  getStaffAttendance,
  getStaffPerformance,
  updateStaffPerformance,
  getAllSalaries,
  getStaffSalary,
  createStaffSalary
  ,
  getUnpaidBookingsForStaff,
  getStaffPaymentSummary,
  getStaffDailySalaries,
  getUnpaidTasksForStaff
  ,
  updateSalary,
  deleteSalary
} = require('../controller/staffController');
const { markBookingsPaid } = require('../controller/staffController');
const { protect, authorize } = require('../middleware/auth');


router.use(protect);



router.route('/')
  .get(authorize('chairman', 'admin', 'manager', 'staff'), getAllStaff)
  .post(authorize('chairman', 'admin', 'manager'), createStaff);


router.route('/:id')
  .get(authorize('chairman', 'admin', 'manager', 'staff'), getStaff)
  .put(authorize('chairman', 'admin', 'manager'), updateStaff)
  .delete(authorize('chairman', 'admin'), deleteStaff);

router.route('/:id/attendance')
  .get(authorize('chairman', 'admin', 'manager'), getStaffAttendance);

router.route('/:id/performance')
  .get(authorize('chairman', 'admin', 'manager'), getStaffPerformance)
  .put(authorize('chairman', 'admin', 'manager'), updateStaffPerformance);

router.route('/:id/salary')
  .get(authorize('chairman', 'admin', 'manager', 'staff'), getStaffSalary)
  .post(authorize('chairman', 'admin', 'manager'), createStaffSalary);

// Salary management by id (edit / delete)
router.route('/salary/:salaryId')
  .put(authorize('chairman', 'admin', 'manager'), updateSalary)
  .delete(authorize('chairman', 'admin'), deleteSalary);

router.route('/:id/daily-salaries')
  .get(authorize('chairman', 'admin', 'manager'), getStaffDailySalaries);

router.route('/:id/pay-bookings')
  .post(authorize('chairman','admin','manager'), markBookingsPaid);

router.route('/:id/unpaid-bookings')
  .get(authorize('chairman','admin','manager','staff'), getUnpaidBookingsForStaff);

router.route('/:id/payment-summary')
  .get(authorize('chairman','admin','manager','staff'), getStaffPaymentSummary);

router.route('/:id/unpaid-tasks')
  .get(authorize('chairman','admin','manager','staff'), getUnpaidTasksForStaff);

module.exports = router; 