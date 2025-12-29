const Task = require('../models/Task');
const Booking = require('../models/Booking');
const Staff = require('../models/Staff');
const taskAutoAssignment = require('../services/taskAutoAssignment');
const automatedMessaging = require('../services/automatedMessaging');
const asyncHandler = require('../utils/asyncHandler');
const ErrorResponse = require('../utils/ErrorResponse');




const getAllTasks = asyncHandler(async (req, res, next) => {
  const { 
    company, 
    branch, 
    booking, 
    staff,
    status, 
    date, 
    startDate, 
    endDate 
  } = req.query;
  
  let query = { isDeleted: false };
  
  
  if (req.user.role === 'staff') {
    query['assignedTo.staff'] = req.user.staffId;
  } else {
    if (company) query.company = company;
    if (req.user.role !== 'chairman' && req.user.branchId) {
      query.branch = req.user.branchId;
    }
  }
  
  if (staff) query['assignedTo.staff'] = staff;
  if (booking) query.booking = booking;
  if (status) query.status = status;

  // Filter by workStartDate/date range if provided
  if (date) {
    const searchDate = new Date(date);
    query.workStartDate = {
      $gte: new Date(searchDate.setHours(0, 0, 0, 0)),
      $lt: new Date(searchDate.setHours(23, 59, 59, 999))
    };
  }

  if (startDate && endDate) {
    query.$or = [
      {
        workStartDate: {
          $gte: new Date(startDate),
          $lte: new Date(endDate)
        }
      },
      {
        scheduledDate: {
          $gte: new Date(startDate),
          $lte: new Date(endDate)
        }
      }
    ];
  }
  
  const tasks = await Task.find(query)
    .populate('booking', 'bookingNumber functionDetails client')
    .populate({ path: 'assignedTo.staff', select: 'employeeId designation name', populate: { path: 'user', select: 'name' } })
    .populate('branch', 'name')
  .sort({ workStartDate: 1 });
  
  res.status(200).json({
    success: true,
    count: tasks.length,
    data: tasks
  });
});




const getTask = asyncHandler(async (req, res, next) => {
  const task = await Task.findById(req.params.id)
    .populate('booking')
    .populate('assignedTo.staff')
    .populate('branch')
    .populate('createdBy', 'name email');
  
  if (!task || task.isDeleted) {
    return next(new ErrorResponse('Task not found', 404));
  }
  
  res.status(200).json({
    success: true,
    data: task
  });
});




const createTask = asyncHandler(async (req, res, next) => {
  const {
    bookingId,
    bookingService,
    workStartDate,
    workEndDate,
    priority = 'medium',
    // estimatedDuration removed
    requirements,
    assignedStaff = [],
    
  } = req.body;
  
  
  const booking = await Booking.findById(bookingId).populate('branch').populate('client');
  if (!booking) {
    return next(new ErrorResponse('Booking not found', 404));
  }
  
  const taskData = {
    booking: bookingId,
    branch: booking.branch || req.user.branchId,
    priority,
    requirements,
    bookingService: bookingService || undefined,
    workStartDate: workStartDate || undefined,
    workEndDate: workEndDate || undefined,
    createdBy: req.user.id,
    status: 'pending'
  };
  
  const task = await Task.create(taskData);
  
  
  if (assignedStaff.length > 0) {
    // assignedStaff can be an array of { staffId, role?, source? }
    const assignmentData = assignedStaff.map((a) => ({
      staff: a.staffId || a,
      role: a.role || 'staff',
      source: a.source || 'branch',
      assignedDate: new Date()
    }));
    
    task.assignedTo = assignmentData;
    task.status = 'assigned';
    await task.save();
    
    
  const staffIds = assignedStaff.map(a => (a && a.staffId ? a.staffId : a));
    const staffMembers = await Staff.find({ _id: { $in: staffIds } }).populate('user');
    await automatedMessaging.sendTaskAssigned({
      staff: staffMembers,
      task: task,
      booking: booking,
      company: { _id: req.user.companyId },
      branch: booking.branch
    });
  }

  // If no assigned staff provided, try to auto-populate from booking assignedStaff or functionDetailsList
  if (assignedStaff.length === 0) {
    // Look for assigned staff inside booking.functionDetailsList (if provided) or booking.staffAssignment
    const autoStaffIds = [];
    if (booking.functionDetailsList && booking.functionDetailsList.length) {
      for (const fd of booking.functionDetailsList) {
        if (fd.assignedStaff && fd.assignedStaff.length) {
          autoStaffIds.push(...fd.assignedStaff.map(s => s.toString()));
        }
      }
    }
    if (autoStaffIds.length === 0 && booking.staffAssignment && booking.staffAssignment.length) {
      autoStaffIds.push(...booking.staffAssignment.map(s => s.staff.toString()));
    }

    if (autoStaffIds.length > 0) {
      const assignmentData = autoStaffIds.map(id => ({ staff: id, role: 'staff', source: 'branch', assignedDate: new Date() }));
      task.assignedTo = assignmentData;
      task.status = 'assigned';
      await task.save();

      const staffMembers = await Staff.find({ _id: { $in: autoStaffIds } }).populate('user');
      await automatedMessaging.sendTaskAssigned({
        staff: staffMembers,
        task: task,
        booking: booking,
        company: { _id: req.user.companyId },
        branch: booking.branch
      });
    }
  }
  
  res.status(201).json({
    success: true,
    data: task
  });
});




const autoAssignTasks = asyncHandler(async (req, res, next) => {
  const { bookingId } = req.params;
  
  try {
    const assignmentResults = await taskAutoAssignment.autoAssignTasks(bookingId);
    
    res.status(200).json({
      success: true,
      message: 'Tasks auto-assigned successfully',
      data: assignmentResults
    });
  } catch (error) {
    return next(new ErrorResponse(error.message, 400));
  }
});




const updateTask = asyncHandler(async (req, res, next) => {
  let task = await Task.findById(req.params.id);
  
  if (!task || task.isDeleted) {
    return next(new ErrorResponse('Task not found', 404));
  }
  
  
  if (req.user.role === 'staff') {
    
    const isAssigned = task.assignedTo.some(assignment => 
      assignment.staff.toString() === req.user.staffId
    );
    if (!isAssigned) {
      return next(new ErrorResponse('Not authorized to update this task', 403));
    }
    
    
    const allowedFields = ['status', 'progress', 'notes', 'actualStartTime', 'actualEndTime'];
    const updateData = {};
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    });
    req.body = updateData;
  }
  
  task = await Task.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  }).populate('assignedTo.staff');
  
  res.status(200).json({
    success: true,
    data: task
  });
});




const assignStaffToTask = asyncHandler(async (req, res, next) => {
  const { staffId, role = 'staff' } = req.body;
  
  const task = await Task.findById(req.params.id);
  if (!task || task.isDeleted) {
    return next(new ErrorResponse('Task not found', 404));
  }
  
  
  const alreadyAssigned = task.assignedTo.some(assignment => 
    assignment.staff.toString() === staffId
  );
  
  if (alreadyAssigned) {
    return next(new ErrorResponse('Staff already assigned to this task', 400));
  }
  
  
  task.assignedTo.push({
    staff: staffId,
    role,
    assignedDate: new Date()
  });
  
  task.status = 'assigned';
  await task.save();
  
  
  const staff = await Staff.findById(staffId).populate('user');
  const booking = await Booking.findById(task.booking).populate('client company branch');
  
  await automatedMessaging.sendTaskAssigned({
    staff: [staff],
    task: task,
    booking: booking,
    company: booking.company,
    branch: booking.branch
  });
  
  res.status(200).json({
    success: true,
    data: task
  });
});




const skipTask = asyncHandler(async (req, res, next) => {
  const { reason } = req.body;
  
  if (!reason) {
    return next(new ErrorResponse('Reason is required for skipping task', 400));
  }
  
  try {
    const result = await taskAutoAssignment.skipTask(
      req.params.id, 
      reason, 
      req.user.id
    );
    
    res.status(200).json({
      success: true,
      message: result.message
    });
  } catch (error) {
    return next(new ErrorResponse(error.message, 400));
  }
});




const completeTask = asyncHandler(async (req, res, next) => {
  const { notes, completionPhotos = [] } = req.body;
  
  const task = await Task.findById(req.params.id)
    .populate('booking')
    .populate('assignedTo.staff');
  
  if (!task || task.isDeleted) {
    return next(new ErrorResponse('Task not found', 404));
  }
  
  
  if (req.user.role === 'staff') {
    const isAssigned = task.assignedTo.some(assignment => 
      assignment.staff._id.toString() === req.user.staffId
    );
    if (!isAssigned) {
      return next(new ErrorResponse('Not authorized to complete this task', 403));
    }
  }
  
  
  task.status = 'completed';
  task.completedAt = new Date();
  task.completionNotes = notes;
  task.completionPhotos = completionPhotos;
  task.actualEndTime = new Date();
  
  await task.save();
  
  
  for (const assignment of task.assignedTo) {
    const staff = await Staff.findById(assignment.staff._id);
    if (staff) {
      staff.performance.completedTasks += 1;
      staff.performance.score = Math.min(100, staff.performance.score + 2); 
      await staff.save();
    }
  }
  
  res.status(200).json({
    success: true,
    data: task
  });
});




const getMyTasks = asyncHandler(async (req, res, next) => {
  if (req.user.role !== 'staff') {
    return next(new ErrorResponse('This endpoint is for staff only', 403));
  }
  
  const { status, date } = req.query;
  let query = {
    'assignedTo.staff': req.user.staffId,
    isDeleted: false
  };
  
  if (status) query.status = status;
  
  if (date) {
    const searchDate = new Date(date);
    query.workStartDate = {
      $gte: new Date(searchDate.setHours(0, 0, 0, 0)),
      $lt: new Date(searchDate.setHours(23, 59, 59, 999))
    };
  } else {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    query.workStartDate = { $gte: today };
  }
  
  const tasks = await Task.find(query)
    .populate('booking', 'bookingNumber functionDetails client')
    .populate('booking.client', 'name phone')
    .sort({ scheduledDate: 1, 'scheduledTime.start': 1 });
  
  res.status(200).json({
    success: true,
    count: tasks.length,
    data: tasks
  });
});




const getTaskStats = asyncHandler(async (req, res, next) => {
  let matchQuery = { isDeleted: false };
  
  
  if (req.user.role === 'staff') {
    matchQuery['assignedTo.staff'] = req.user.staffId;
  } else {
    matchQuery.company = req.user.companyId;
    if (req.user.role !== 'chairman' && req.user.branchId) {
      matchQuery.branch = req.user.branchId;
    }
  }
  
  const stats = await Task.aggregate([
    { $match: matchQuery },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        pending: {
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] }
        },
        assigned: {
          $sum: { $cond: [{ $eq: ['$status', 'assigned'] }, 1, 0] }
        },
        inProgress: {
          $sum: { $cond: [{ $eq: ['$status', 'in_progress'] }, 1, 0] }
        },
        completed: {
          $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
        },
        skipped: {
          $sum: { $cond: [{ $eq: ['$status', 'skipped'] }, 1, 0] }
        }
      }
    }
  ]);
  
  res.status(200).json({
    success: true,
    data: stats[0] || { total: 0, pending: 0, assigned: 0, inProgress: 0, completed: 0, skipped: 0 }
  });
});

module.exports = {
  getAllTasks,
  getTask,
  createTask,
  autoAssignTasks,
  updateTask,
  assignStaffToTask,
  skipTask,
  completeTask,
  getMyTasks,
  getTaskStats
};
