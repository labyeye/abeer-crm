# 🎨 Frontend RBAC Implementation - Code Snippets

## Quick Copy-Paste Code for Frontend Implementation

---

## 1. Sidebar Menu Filtering

### Option A: Using Object-Based Approach

```tsx
// components/Sidebar.tsx
import { useAuth } from '@/hooks/useAuth';

const Sidebar = () => {
  const { user } = useAuth();
  
  // Define which menus are visible for each role
  const isVisible = {
    // Dashboard - visible to all
    dashboard: true,
    
    // Staff Management
    staffList: ['chairman', 'admin'].includes(user.role),
    myProfile: user.role === 'staff',
    
    // Client Management  
    clientList: ['chairman', 'admin'].includes(user.role),
    
    // Branch Management - Only chairman
    branchList: user.role === 'chairman',
    
    // Bookings
    allBookings: ['chairman', 'admin'].includes(user.role),
    myBookings: ['staff', 'client'].includes(user.role),
    
    // Salary
    salaryManagement: ['chairman', 'admin'].includes(user.role),
    mySalary: user.role === 'staff',
    
    // Attendance
    attendanceManagement: ['chairman', 'admin'].includes(user.role),
    myAttendance: user.role === 'staff',
    
    // Financial Requests
    advanceManagement: ['chairman', 'admin'].includes(user.role),
    requestAdvance: user.role === 'staff',
    loanManagement: ['chairman', 'admin'].includes(user.role),
    requestLoan: user.role === 'client' && user.category === 'professional',
    reimbursementManagement: ['chairman', 'admin'].includes(user.role),
    requestReimbursement: user.role === 'staff' || (user.role === 'client' && user.category === 'professional'),
    
    // Inventory & Categories
    inventory: ['chairman', 'admin'].includes(user.role),
    categories: ['chairman', 'admin'].includes(user.role),
    
    // Reports
    reports: ['chairman', 'admin'].includes(user.role),
  };
  
  return (
    <aside className="sidebar">
      {/* Dashboard - Always visible */}
      <MenuItem to="/" icon={<HomeIcon />}>
        Dashboard
      </MenuItem>
      
      {/* Staff Section */}
      {(isVisible.staffList || isVisible.myProfile) && (
        <MenuSection title="Staff">
          {isVisible.staffList && (
            <MenuItem to="/staff" icon={<UsersIcon />}>
              All Staff
            </MenuItem>
          )}
          {isVisible.myProfile && (
            <MenuItem to="/my-profile" icon={<UserIcon />}>
              My Profile
            </MenuItem>
          )}
        </MenuSection>
      )}
      
      {/* Clients Section */}
      {isVisible.clientList && (
        <MenuSection title="Clients">
          <MenuItem to="/clients" icon={<UsersIcon />}>
            All Clients
          </MenuItem>
        </MenuSection>
      )}
      
      {/* Branches - Chairman only */}
      {isVisible.branchList && (
        <MenuSection title="Branches">
          <MenuItem to="/branches" icon={<BuildingIcon />}>
            Branch Management
          </MenuItem>
        </MenuSection>
      )}
      
      {/* Bookings Section */}
      <MenuSection title="Bookings">
        {isVisible.allBookings && (
          <MenuItem to="/bookings" icon={<CalendarIcon />}>
            All Bookings
          </MenuItem>
        )}
        {isVisible.myBookings && (
          <MenuItem to="/my-bookings" icon={<CalendarIcon />}>
            My Bookings
          </MenuItem>
        )}
      </MenuSection>
      
      {/* Salary & Finance Section */}
      {(isVisible.salaryManagement || isVisible.mySalary || isVisible.requestAdvance) && (
        <MenuSection title="Salary & Finance">
          {isVisible.salaryManagement && (
            <MenuItem to="/salary" icon={<CurrencyIcon />}>
              Salary Management
            </MenuItem>
          )}
          {isVisible.mySalary && (
            <MenuItem to="/my-salary" icon={<CurrencyIcon />}>
              My Salary
            </MenuItem>
          )}
          {isVisible.advanceManagement && (
            <MenuItem to="/advances" icon={<DollarIcon />}>
              Advance Management
            </MenuItem>
          )}
          {isVisible.requestAdvance && (
            <MenuItem to="/request-advance" icon={<DollarIcon />}>
              Request Advance
            </MenuItem>
          )}
        </MenuSection>
      )}
      
      {/* Attendance Section */}
      {(isVisible.attendanceManagement || isVisible.myAttendance) && (
        <MenuSection title="Attendance">
          {isVisible.attendanceManagement && (
            <MenuItem to="/attendance" icon={<ClockIcon />}>
              Attendance Management
            </MenuItem>
          )}
          {isVisible.myAttendance && (
            <MenuItem to="/my-attendance" icon={<ClockIcon />}>
              My Attendance
            </MenuItem>
          )}
        </MenuSection>
      )}
      
      {/* Loan & Reimbursement */}
      {(isVisible.loanManagement || isVisible.requestLoan || isVisible.reimbursementManagement || isVisible.requestReimbursement) && (
        <MenuSection title="Requests">
          {isVisible.loanManagement && (
            <MenuItem to="/loans" icon={<BankIcon />}>
              Loan Management
            </MenuItem>
          )}
          {isVisible.requestLoan && (
            <MenuItem to="/request-loan" icon={<BankIcon />}>
              Request Loan
            </MenuItem>
          )}
          {isVisible.reimbursementManagement && (
            <MenuItem to="/reimbursements" icon={<ReceiptIcon />}>
              Reimbursement Management
            </MenuItem>
          )}
          {isVisible.requestReimbursement && (
            <MenuItem to="/request-reimbursement" icon={<ReceiptIcon />}>
              Request Reimbursement
            </MenuItem>
          )}
        </MenuSection>
      )}
      
      {/* Inventory */}
      {isVisible.inventory && (
        <MenuSection title="Inventory">
          <MenuItem to="/inventory" icon={<BoxIcon />}>
            Inventory Management
          </MenuItem>
        </MenuSection>
      )}
      
      {/* Categories */}
      {isVisible.categories && (
        <MenuSection title="Settings">
          <MenuItem to="/categories" icon={<TagIcon />}>
            Service Categories
          </MenuItem>
        </MenuSection>
      )}
      
      {/* Reports */}
      {isVisible.reports && (
        <MenuSection title="Reports">
          <MenuItem to="/reports" icon={<ChartIcon />}>
            Analytics & Reports
          </MenuItem>
        </MenuSection>
      )}
    </aside>
  );
};

export default Sidebar;
```

---

## 2. API Calls with Branch Filtering

```tsx
// hooks/useStaff.ts
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

export const useStaff = (filters = {}) => {
  const { user } = useAuth();
  
  // Auto-add branch filter for non-chairman users
  const params = {
    ...filters,
    ...(user.role !== 'chairman' && user.branchId && { branch: user.branchId })
  };
  
  return useQuery({
    queryKey: ['staff', params],
    queryFn: () => api.get('/api/staff', { params }),
  });
};

// Usage in component
const StaffList = () => {
  const { data: staff, isLoading } = useStaff();
  // staff will automatically be filtered by branch for non-chairman users
};
```

```tsx
// hooks/useClients.ts
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

export const useClients = (filters = {}) => {
  const { user } = useAuth();
  
  // Auto-add branch filter for non-chairman users
  const params = {
    ...filters,
    ...(user.role !== 'chairman' && user.branchId && { branch: user.branchId })
  };
  
  return useQuery({
    queryKey: ['clients', params],
    queryFn: () => api.get('/api/clients', { params }),
  });
};
```

---

## 3. Dropdown Filters with Branch Restriction

```tsx
// components/StaffDropdown.tsx
import { useAuth } from '@/hooks/useAuth';
import { useStaff } from '@/hooks/useStaff';

const StaffDropdown = ({ value, onChange, ...props }) => {
  const { user } = useAuth();
  
  // Automatically filtered by branch for non-chairman
  const { data: staff } = useStaff();
  
  return (
    <Select value={value} onChange={onChange} {...props}>
      <option value="">Select Staff</option>
      {staff?.data?.map(s => (
        <option key={s._id} value={s._id}>
          {s.name} ({s.employeeId})
        </option>
      ))}
    </Select>
  );
};

export default StaffDropdown;
```

```tsx
// components/BranchSelector.tsx - Chairman Only
import { useAuth } from '@/hooks/useAuth';
import { useBranches } from '@/hooks/useBranches';

const BranchSelector = ({ value, onChange }) => {
  const { user } = useAuth();
  const { data: branches } = useBranches();
  
  // Only show for chairman
  if (user.role !== 'chairman') {
    return null;
  }
  
  return (
    <Select value={value} onChange={onChange}>
      <option value="">All Branches</option>
      {branches?.data?.map(branch => (
        <option key={branch._id} value={branch._id}>
          {branch.name} ({branch.code})
        </option>
      ))}
    </Select>
  );
};

export default BranchSelector;
```

---

## 4. Hide Financial Data in Booking Views

```tsx
// components/BookingCard.tsx
import { useAuth } from '@/hooks/useAuth';

const BookingCard = ({ booking }) => {
  const { user } = useAuth();
  const isStaff = user.role === 'staff';
  
  return (
    <div className="booking-card">
      <h3>{booking.bookingNumber}</h3>
      <p>Client: {booking.client.name}</p>
      <p>Date: {new Date(booking.date).toLocaleDateString()}</p>
      <p>Location: {booking.location}</p>
      <p>Status: {booking.status}</p>
      
      {/* Hide financial data for staff */}
      {!isStaff && (
        <div className="financial-info">
          <p>Total Amount: ₹{booking.totalAmount?.toLocaleString()}</p>
          <p>Advance Paid: ₹{booking.advance?.toLocaleString()}</p>
          <p>Balance: ₹{booking.balanceAmount?.toLocaleString()}</p>
          <p>Payment Status: {booking.paymentStatus}</p>
        </div>
      )}
      
      {isStaff && (
        <p className="text-sm text-gray-500">
          Financial details are hidden for staff
        </p>
      )}
    </div>
  );
};

export default BookingCard;
```

---

## 5. Auto-fill Branch in Forms

```tsx
// components/StaffForm.tsx
import { useAuth } from '@/hooks/useAuth';
import { useForm } from 'react-hook-form';

const StaffForm = ({ initialData, onSubmit }) => {
  const { user } = useAuth();
  const { register, handleSubmit, setValue } = useForm({
    defaultValues: initialData
  });
  
  // Auto-fill branch for non-chairman users
  useEffect(() => {
    if (user.role !== 'chairman' && user.branchId) {
      setValue('branch', user.branchId);
    }
  }, [user, setValue]);
  
  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input {...register('name')} placeholder="Name" required />
      <input {...register('email')} type="email" placeholder="Email" required />
      <input {...register('phone')} placeholder="Phone" required />
      
      {/* Show branch selector only for chairman */}
      {user.role === 'chairman' ? (
        <select {...register('branch')} required>
          <option value="">Select Branch</option>
          {/* Branch options */}
        </select>
      ) : (
        <input
          type="hidden"
          {...register('branch')}
          value={user.branchId}
        />
      )}
      
      <button type="submit">Create Staff</button>
    </form>
  );
};

export default StaffForm;
```

---

## 6. Protected Routes

```tsx
// components/ProtectedRoute.tsx
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles: string[];
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ 
  children, 
  allowedRoles 
}) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  
  if (isLoading) {
    return <div>Loading...</div>;
  }
  
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }
  
  return <>{children}</>;
};

export default ProtectedRoute;
```

```tsx
// App.tsx - Route Configuration
import { Routes, Route } from 'react-router-dom';
import ProtectedRoute from '@/components/ProtectedRoute';

function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/unauthorized" element={<Unauthorized />} />
      
      {/* Staff Management - Chairman & Admin only */}
      <Route path="/staff" element={
        <ProtectedRoute allowedRoles={['chairman', 'admin']}>
          <StaffList />
        </ProtectedRoute>
      } />
      
      {/* My Profile - Staff only */}
      <Route path="/my-profile" element={
        <ProtectedRoute allowedRoles={['staff']}>
          <MyProfile />
        </ProtectedRoute>
      } />
      
      {/* Branches - Chairman only */}
      <Route path="/branches" element={
        <ProtectedRoute allowedRoles={['chairman']}>
          <BranchList />
        </ProtectedRoute>
      } />
      
      {/* Bookings - Different views by role */}
      <Route path="/bookings" element={
        <ProtectedRoute allowedRoles={['chairman', 'admin']}>
          <AllBookings />
        </ProtectedRoute>
      } />
      
      <Route path="/my-bookings" element={
        <ProtectedRoute allowedRoles={['staff', 'client']}>
          <MyBookings />
        </ProtectedRoute>
      } />
      
      {/* Financial Requests */}
      <Route path="/request-loan" element={
        <ProtectedRoute allowedRoles={['client']}>
          <RequestLoan />
        </ProtectedRoute>
      } />
      
      <Route path="/request-advance" element={
        <ProtectedRoute allowedRoles={['staff']}>
          <RequestAdvance />
        </ProtectedRoute>
      } />
    </Routes>
  );
}
```

---

## 7. Conditional Button Rendering

```tsx
// components/BookingActions.tsx
import { useAuth } from '@/hooks/useAuth';

const BookingActions = ({ booking }) => {
  const { user } = useAuth();
  
  return (
    <div className="actions">
      {/* View button - all users can view */}
      <button onClick={() => navigate(`/bookings/${booking._id}`)}>
        View Details
      </button>
      
      {/* Edit button - only chairman and admin */}
      {['chairman', 'admin'].includes(user.role) && (
        <button onClick={() => navigate(`/bookings/${booking._id}/edit`)}>
          Edit
        </button>
      )}
      
      {/* Delete button - only chairman and admin */}
      {['chairman', 'admin'].includes(user.role) && (
        <button onClick={handleDelete} className="danger">
          Delete
        </button>
      )}
      
      {/* Payment button - only if user has access to financial data */}
      {user.role !== 'staff' && (
        <button onClick={() => navigate(`/bookings/${booking._id}/payment`)}>
          Add Payment
        </button>
      )}
    </div>
  );
};
```

---

## 8. Role-Based Dashboard

```tsx
// pages/Dashboard.tsx
import { useAuth } from '@/hooks/useAuth';

const Dashboard = () => {
  const { user } = useAuth();
  
  return (
    <div className="dashboard">
      <h1>Welcome, {user.name}!</h1>
      
      {/* Chairman Dashboard */}
      {user.role === 'chairman' && (
        <>
          <StatsCards />
          <BranchOverview />
          <RevenueChart />
          <RecentBookings />
        </>
      )}
      
      {/* Branch Admin Dashboard */}
      {user.role === 'admin' && (
        <>
          <BranchStatsCards branchId={user.branchId} />
          <StaffPerformance branchId={user.branchId} />
          <BranchRevenue branchId={user.branchId} />
          <RecentBookings branchId={user.branchId} />
        </>
      )}
      
      {/* Staff Dashboard */}
      {user.role === 'staff' && (
        <>
          <MyStatsCards />
          <MyUpcomingBookings />
          <MySalaryHistory />
          <MyAttendance />
        </>
      )}
      
      {/* Client Dashboard */}
      {user.role === 'client' && (
        <>
          <MyBookingStats />
          <MyRecentBookings />
          <MyPaymentHistory />
          {user.category === 'professional' && <MyWorkAssignments />}
        </>
      )}
    </div>
  );
};

export default Dashboard;
```

---

## Quick Implementation Checklist

### Step 1: Sidebar (30 minutes)
- [ ] Copy sidebar code from snippet above
- [ ] Update menu items to match your existing structure
- [ ] Test with different user roles

### Step 2: API Filtering (20 minutes)
- [ ] Create/update custom hooks (useStaff, useClients, etc.)
- [ ] Add automatic branch filtering
- [ ] Test API calls with different roles

### Step 3: Dropdowns (15 minutes)
- [ ] Update staff dropdown to use filtered data
- [ ] Update client dropdown to use filtered data
- [ ] Add branch selector (chairman only)

### Step 4: Forms (20 minutes)
- [ ] Auto-fill branch for non-chairman users
- [ ] Hide branch selector for non-chairman
- [ ] Test form submissions

### Step 5: Protected Routes (30 minutes)
- [ ] Create ProtectedRoute component
- [ ] Update all routes with role requirements
- [ ] Create Unauthorized page
- [ ] Test navigation with different roles

### Step 6: Hide Financial Data (15 minutes)
- [ ] Update booking card/list components
- [ ] Conditionally hide financial fields for staff
- [ ] Test with staff login

### Total Time: ~2.5 hours

---

**Need Help?** Check `RBAC_IMPLEMENTATION_COMPLETE.md` for detailed documentation!
