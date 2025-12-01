# Frontend RBAC Implementation Guide

## ✅ Completed Implementation

### 1. Sidebar Navigation (Sidebar.tsx)
**Status: COMPLETE**

The sidebar has been updated with proper role-based menu filtering:

- **Chairman**: Full access to all management features
- **Branch Admin**: Branch-scoped management (staff, clients, bookings, finance, inventory, attendance, categories, reports)
- **Staff**: Personal views (my-profile, my-salary, my-bookings, my-attendance, tasks, request-reimbursement)
- **Client**: Personal bookings view (my-bookings)
- **Professional Client**: Extended access (my-bookings, request-loan)

**Key Changes:**
```typescript
// Separate menu items for different roles
- "All Bookings" (chairman/admin) vs "My Bookings" (staff/client)
- "Staff Management" (chairman/admin) vs "My Profile" (staff)
- "Salary Management" (chairman/admin) vs "My Salary" (staff)
- "Attendance Management" (chairman/admin) vs "My Attendance" (staff)
- "Loan Management" (chairman/admin) vs "Request Loan" (client)
- "Reimbursement Management" (chairman/admin) vs "Request Reimbursement" (staff)
```

### 2. Route Protection (DashboardLayout.tsx)
**Status: COMPLETE**

The DashboardLayout now enforces role-based access at the route level:

```typescript
const hasAccess = (tabId: string, allowedRoles: string[]): boolean => {
  if (!user) return false;
  return allowedRoles.includes(user.role);
};
```

**Protected Routes:**
- Branch Management → Chairman only
- Staff Management → Chairman, Admin
- Client Management → Chairman, Admin
- Finance → Chairman, Admin
- All financial management → Chairman, Admin
- Personal views → Respective roles only

If a user tries to access a route they don't have permission for, they're redirected to Dashboard.

### 3. ProtectedRoute Component
**Status: COMPLETE**

Created `frontend/src/components/auth/ProtectedRoute.tsx` for route-level security:

```typescript
<ProtectedRoute allowedRoles={['chairman', 'admin']}>
  <StaffManagement />
</ProtectedRoute>
```

Features:
- Role-based access control
- Permission-based access control
- Custom fallback routes
- Automatic redirect to login if not authenticated

---

## 🔶 Pending Implementation

### 4. API Hooks with Auto Branch Filtering

**Required Changes:**

#### A. Create Branch-Aware Hooks

**File: `frontend/src/hooks/useBranchFilter.ts`** (NEW)
```typescript
import { useAuth } from '../contexts/AuthContext';

/**
 * RBAC: Returns branch filter based on user role
 * Chairman: No filter (all branches)
 * Admin: Filter by user's branchId
 */
export const useBranchFilter = () => {
  const { user } = useAuth();

  const getBranchFilter = () => {
    if (!user) return {};
    
    // Chairman sees all data
    if (user.role === 'chairman') {
      return {};
    }
    
    // Admin sees only their branch
    if (user.role === 'admin' && user.branchId) {
      return { branchId: user.branchId };
    }
    
    return {};
  };

  const appendBranchFilter = (params: any = {}) => {
    return { ...params, ...getBranchFilter() };
  };

  return { getBranchFilter, appendBranchFilter, branchId: user?.branchId };
};
```

#### B. Update Staff API Hook

**File: `frontend/src/hooks/useStaff.ts`**
```typescript
import { useBranchFilter } from './useBranchFilter';

export const useStaff = () => {
  const { appendBranchFilter } = useBranchFilter();
  
  const fetchStaff = useQuery({
    queryKey: ['staff', appendBranchFilter()],
    queryFn: async () => {
      const params = appendBranchFilter();
      const response = await api.get('/staff', { params });
      return response.data;
    }
  });
  
  return { fetchStaff };
};
```

#### C. Update Client API Hook

**File: `frontend/src/hooks/useClients.ts`**
```typescript
import { useBranchFilter } from './useBranchFilter';

export const useClients = () => {
  const { appendBranchFilter } = useBranchFilter();
  
  const fetchClients = useQuery({
    queryKey: ['clients', appendBranchFilter()],
    queryFn: async () => {
      const params = appendBranchFilter();
      const response = await api.get('/clients', { params });
      return response.data;
    }
  });
  
  return { fetchClients };
};
```

#### D. Update Booking API Hook

**File: `frontend/src/hooks/useBookings.ts`**
```typescript
import { useAuth } from '../contexts/AuthContext';
import { useBranchFilter } from './useBranchFilter';

export const useBookings = () => {
  const { user } = useAuth();
  const { appendBranchFilter } = useBranchFilter();
  
  const fetchBookings = useQuery({
    queryKey: ['bookings', appendBranchFilter(), user?.role],
    queryFn: async () => {
      let params = appendBranchFilter();
      
      // Staff sees only assigned bookings
      if (user?.role === 'staff' && user.staffId) {
        params = { ...params, staffId: user.staffId };
      }
      
      // Client sees only their bookings
      if (user?.role === 'client' && user.clientId) {
        params = { ...params, clientId: user.clientId };
      }
      
      const response = await api.get('/bookings', { params });
      return response.data;
    }
  });
  
  return { fetchBookings };
};
```

---

### 5. Form Components with Auto-Fill Branch

**Required Changes:**

#### A. Create Staff Form

**File: `frontend/src/components/staff/StaffForm.tsx`**
```typescript
import { useAuth } from '../../contexts/AuthContext';
import { useBranchFilter } from '../../hooks/useBranchFilter';

const StaffForm = () => {
  const { user } = useAuth();
  const { branchId } = useBranchFilter();
  
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    branchId: branchId || '', // RBAC: Auto-fill branch for admin
    // ... other fields
  });

  return (
    <form>
      {/* RBAC: Show branch selector only for chairman */}
      {user?.role === 'chairman' && (
        <select 
          name="branchId" 
          value={formData.branchId}
          onChange={handleChange}
          required
        >
          <option value="">Select Branch</option>
          {branches.map(branch => (
            <option key={branch._id} value={branch._id}>
              {branch.name}
            </option>
          ))}
        </select>
      )}
      
      {/* RBAC: Hide branch selector for admin (auto-filled) */}
      {user?.role === 'admin' && (
        <input type="hidden" name="branchId" value={branchId} />
      )}
      
      {/* Rest of form fields */}
    </form>
  );
};
```

#### B. Create Client Form

**File: `frontend/src/components/clients/ClientForm.tsx`**
```typescript
import { useAuth } from '../../contexts/AuthContext';
import { useBranchFilter } from '../../hooks/useBranchFilter';

const ClientForm = () => {
  const { user } = useAuth();
  const { branchId } = useBranchFilter();
  
  const [formData, setFormData] = useState({
    name: '',
    contactNumber: '',
    branchId: branchId || '', // RBAC: Auto-fill branch for admin
    category: 'normal',
    // ... other fields
  });

  return (
    <form>
      {/* RBAC: Show branch selector only for chairman */}
      {user?.role === 'chairman' && (
        <select 
          name="branchId" 
          value={formData.branchId}
          onChange={handleChange}
          required
        >
          <option value="">Select Branch</option>
          {branches.map(branch => (
            <option key={branch._id} value={branch._id}>
              {branch.name}
            </option>
          ))}
        </select>
      )}
      
      {/* RBAC: Hide branch selector for admin (auto-filled) */}
      {user?.role === 'admin' && (
        <input type="hidden" name="branchId" value={branchId} />
      )}
      
      {/* Client Category - Show for all */}
      <select 
        name="category" 
        value={formData.category}
        onChange={handleChange}
      >
        <option value="normal">Normal Client</option>
        <option value="professional">Professional Client</option>
      </select>
      
      {/* Rest of form fields */}
    </form>
  );
};
```

#### C. Create Booking Form

**File: `frontend/src/components/bookings/BookingForm.tsx`**
```typescript
import { useAuth } from '../../contexts/AuthContext';
import { useBranchFilter } from '../../hooks/useBranchFilter';

const BookingForm = () => {
  const { user } = useAuth();
  const { branchId } = useBranchFilter();
  
  const [formData, setFormData] = useState({
    clientId: '',
    serviceCategory: '',
    bookingDate: '',
    branchId: branchId || '', // RBAC: Auto-fill branch for admin
    // ... other fields
  });

  return (
    <form>
      {/* RBAC: Show branch selector only for chairman */}
      {user?.role === 'chairman' && (
        <select 
          name="branchId" 
          value={formData.branchId}
          onChange={handleChange}
          required
        >
          <option value="">Select Branch</option>
          {branches.map(branch => (
            <option key={branch._id} value={branch._id}>
              {branch.name}
            </option>
          ))}
        </select>
      )}
      
      {/* RBAC: Hide branch selector for admin (auto-filled) */}
      {user?.role === 'admin' && (
        <input type="hidden" name="branchId" value={branchId} />
      )}
      
      {/* Rest of form fields */}
    </form>
  );
};
```

---

### 6. Hide Financial Data in Booking Views

**Required Changes:**

#### A. Booking List Component

**File: `frontend/src/components/bookings/BookingList.tsx`**
```typescript
import { useAuth } from '../../contexts/AuthContext';

const BookingList = ({ bookings }) => {
  const { user } = useAuth();
  
  // RBAC: Check if user can see financial data
  const canViewFinancials = user?.role === 'chairman' || user?.role === 'admin';

  return (
    <table>
      <thead>
        <tr>
          <th>Booking ID</th>
          <th>Client</th>
          <th>Service</th>
          <th>Date</th>
          <th>Status</th>
          
          {/* RBAC: Hide financial columns for staff */}
          {canViewFinancials && (
            <>
              <th>Total Amount</th>
              <th>Advance</th>
              <th>Balance</th>
            </>
          )}
          
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        {bookings.map(booking => (
          <tr key={booking._id}>
            <td>{booking.bookingId}</td>
            <td>{booking.clientName}</td>
            <td>{booking.serviceCategory}</td>
            <td>{booking.bookingDate}</td>
            <td>{booking.status}</td>
            
            {/* RBAC: Hide financial data for staff */}
            {canViewFinancials && (
              <>
                <td>₹{booking.totalAmount}</td>
                <td>₹{booking.advanceAmount}</td>
                <td>₹{booking.balanceAmount}</td>
              </>
            )}
            
            <td>
              <button>View</button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
```

#### B. Booking Detail Component

**File: `frontend/src/components/bookings/BookingDetail.tsx`**
```typescript
import { useAuth } from '../../contexts/AuthContext';

const BookingDetail = ({ booking }) => {
  const { user } = useAuth();
  
  // RBAC: Check if user can see financial data
  const canViewFinancials = user?.role === 'chairman' || user?.role === 'admin';

  return (
    <div className="booking-detail">
      <h2>Booking Details</h2>
      
      {/* Basic Information - Visible to all */}
      <div className="section">
        <h3>Basic Information</h3>
        <p><strong>Booking ID:</strong> {booking.bookingId}</p>
        <p><strong>Client:</strong> {booking.clientName}</p>
        <p><strong>Service:</strong> {booking.serviceCategory}</p>
        <p><strong>Date:</strong> {booking.bookingDate}</p>
        <p><strong>Status:</strong> {booking.status}</p>
      </div>
      
      {/* RBAC: Financial Information - Hidden from staff */}
      {canViewFinancials && (
        <div className="section">
          <h3>Financial Information</h3>
          <p><strong>Total Amount:</strong> ₹{booking.totalAmount}</p>
          <p><strong>Advance Amount:</strong> ₹{booking.advanceAmount}</p>
          <p><strong>Balance Amount:</strong> ₹{booking.balanceAmount}</p>
          
          {/* Payment History */}
          {booking.payments && booking.payments.length > 0 && (
            <div>
              <h4>Payment History</h4>
              <ul>
                {booking.payments.map(payment => (
                  <li key={payment._id}>
                    ₹{payment.amount} - {payment.date} - {payment.method}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      
      {/* Service Details - Visible to all */}
      <div className="section">
        <h3>Service Details</h3>
        <p><strong>Staff Assigned:</strong> {booking.staffName}</p>
        <p><strong>Notes:</strong> {booking.notes}</p>
      </div>
    </div>
  );
};
```

---

### 7. Dropdown Filters with Branch Restriction

**Required Changes:**

#### A. Staff Dropdown

**File: `frontend/src/components/common/StaffDropdown.tsx`**
```typescript
import { useAuth } from '../../contexts/AuthContext';
import { useBranchFilter } from '../../hooks/useBranchFilter';

const StaffDropdown = ({ value, onChange }) => {
  const { user } = useAuth();
  const { appendBranchFilter } = useBranchFilter();
  
  const { data: staff } = useQuery({
    queryKey: ['staff', appendBranchFilter()],
    queryFn: async () => {
      // RBAC: Auto-filter by branch for admin
      const params = appendBranchFilter();
      const response = await api.get('/staff', { params });
      return response.data;
    }
  });

  return (
    <select value={value} onChange={onChange}>
      <option value="">Select Staff</option>
      {staff?.map(s => (
        <option key={s._id} value={s._id}>
          {s.name} {user?.role !== 'chairman' && `(${s.branchName})`}
        </option>
      ))}
    </select>
  );
};
```

#### B. Client Dropdown

**File: `frontend/src/components/common/ClientDropdown.tsx`**
```typescript
import { useAuth } from '../../contexts/AuthContext';
import { useBranchFilter } from '../../hooks/useBranchFilter';

const ClientDropdown = ({ value, onChange, category }) => {
  const { user } = useAuth();
  const { appendBranchFilter } = useBranchFilter();
  
  const { data: clients } = useQuery({
    queryKey: ['clients', appendBranchFilter(), category],
    queryFn: async () => {
      // RBAC: Auto-filter by branch for admin
      let params = appendBranchFilter();
      if (category) {
        params = { ...params, category };
      }
      const response = await api.get('/clients', { params });
      return response.data;
    }
  });

  return (
    <select value={value} onChange={onChange}>
      <option value="">Select Client</option>
      {clients?.map(c => (
        <option key={c._id} value={c._id}>
          {c.name} {c.category === 'professional' && '(Professional)'}
        </option>
      ))}
    </select>
  );
};
```

---

## 🔍 Testing Checklist

### Chairman Role
- [ ] Can see all branches in dropdowns
- [ ] Can view all staff across all branches
- [ ] Can view all clients across all branches
- [ ] Can view all bookings with full financial data
- [ ] Can access all management pages
- [ ] Can see financial columns in booking list
- [ ] Can see payment history in booking details

### Branch Admin Role
- [ ] Cannot see branch selector in forms
- [ ] Can only see staff from their branch
- [ ] Can only see clients from their branch
- [ ] Can only see bookings from their branch
- [ ] Can view full financial data
- [ ] Cannot access branch management page
- [ ] Can access all management pages except branch management

### Staff Role
- [ ] Can see "My Profile" instead of "Staff Management"
- [ ] Can see "My Salary" instead of "Salary Management"
- [ ] Can see "My Bookings" instead of "All Bookings"
- [ ] Can see "My Attendance" instead of "Attendance Management"
- [ ] Cannot see financial data in booking list
- [ ] Cannot see payment history in booking details
- [ ] Can see "Request Reimbursement" option
- [ ] Cannot access finance, inventory, categories, reports

### Client Role
- [ ] Can only see "My Bookings"
- [ ] Can only see their own bookings
- [ ] Cannot see any management features
- [ ] Cannot see financial data

### Professional Client Role
- [ ] Same as Client role
- [ ] Additionally has "Request Loan" option
- [ ] Can request reimbursements

---

## 📝 Implementation Priority

1. ✅ **COMPLETE**: Sidebar role-based filtering
2. ✅ **COMPLETE**: Route protection in DashboardLayout
3. ✅ **COMPLETE**: ProtectedRoute component
4. 🔶 **TODO**: Create useBranchFilter hook
5. 🔶 **TODO**: Update API hooks (useStaff, useClients, useBookings)
6. 🔶 **TODO**: Update form components (Staff, Client, Booking forms)
7. 🔶 **TODO**: Update booking views to hide financial data
8. 🔶 **TODO**: Create branch-filtered dropdown components

---

## 🎯 Next Steps

1. Create `useBranchFilter` hook
2. Update all API hooks to use automatic branch filtering
3. Update all form components to auto-fill branch for admin
4. Update booking list and detail components to conditionally hide financial data
5. Create reusable dropdown components with branch filtering
6. Test all roles thoroughly

---

## 📚 Related Documentation

- Backend RBAC Implementation: `RBAC_IMPLEMENTATION_COMPLETE.md`
- Backend RBAC Summary: `RBAC_IMPLEMENTATION_SUMMARY.md`
- Frontend RBAC Snippets: `FRONTEND_RBAC_SNIPPETS.md`
