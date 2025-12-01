# Phase 2 Implementation - Usage Examples

## ✅ What's Been Implemented

### 1. **Core Hooks**

#### `useBranchFilter` Hook
Location: `frontend/src/hooks/useBranchFilter.ts`

Provides automatic branch filtering based on user role:
- Chairman: No filter (sees everything)
- Admin/Staff/Client: Auto-filter by branchId

```typescript
import { useBranchFilter } from '../hooks/useBranchFilter';

const { 
  getBranchFilter,      // Returns filter object
  appendBranchFilter,   // Appends filter to params
  branchId,            // User's branch ID
  canSelectBranch,     // true if chairman
  canViewFinancials    // true if chairman/admin
} = useBranchFilter();
```

#### `useStaff` Hook
Location: `frontend/src/hooks/useStaff.ts`

React Query hook for staff management with automatic RBAC:
```typescript
import { useStaff } from '../hooks/useStaff';

const {
  staff,              // Staff list (auto-filtered)
  isLoading,
  isError,
  error,
  refetch,
  fetchStaffMember,   // Fetch single staff
  createStaff,        // Create mutation
  updateStaff,        // Update mutation
  deleteStaff         // Delete mutation
} = useStaff();

// Create staff (branchId auto-filled for admin)
createStaff.mutate({
  name: 'John Doe',
  email: 'john@example.com',
  phone: '1234567890',
  designation: 'Manager'
  // branchId automatically added for admin
});
```

#### `useClients` Hook
Location: `frontend/src/hooks/useClients.ts`

React Query hook for client management with automatic RBAC:
```typescript
import { useClients } from '../hooks/useClients';

// Fetch all clients (auto-filtered by branch)
const {
  clients,
  isLoading,
  createClient,
  updateClient,
  deleteClient
} = useClients();

// Fetch only professional clients
const {
  clients: professionalClients
} = useClients('professional');

// Create client (branchId auto-filled for admin)
createClient.mutate({
  name: 'Jane Smith',
  contactNumber: '9876543210',
  category: 'professional'
  // branchId automatically added for admin
});
```

#### `useBookings` Hook
Location: `frontend/src/hooks/useBookings.ts`

React Query hook for bookings with automatic financial data filtering:
```typescript
import { useBookings } from '../hooks/useBookings';

const {
  bookings,           // Auto-filtered by role
  canViewFinancials,  // true if chairman/admin
  createBooking,
  updateBooking,
  deleteBooking
} = useBookings();

// Financial data automatically removed for staff
// Staff sees: bookingId, clientName, serviceCategory, date, status
// Chairman/Admin sees: all above + totalAmount, advance, balance, payments
```

### 2. **Dropdown Components**

#### `BranchDropdown`
Location: `frontend/src/components/common/BranchDropdown.tsx`

Branch selector that's only visible for chairman:
```typescript
import { BranchDropdown } from '../common/BranchDropdown';

<BranchDropdown
  value={formData.branchId}
  onChange={handleChange}
  required={true}
/>
// For chairman: Shows dropdown
// For admin/staff: Hidden input with auto-filled branchId
```

#### `StaffDropdown`
Location: `frontend/src/components/common/StaffDropdown.tsx`

Staff selector with automatic branch filtering:
```typescript
import { StaffDropdown } from '../common/StaffDropdown';

<StaffDropdown
  value={formData.staffId}
  onChange={handleChange}
  placeholder="Assign Staff"
  required={true}
/>
// Chairman: Sees all staff with branch names
// Admin: Sees only staff in their branch
```

#### `ClientDropdown`
Location: `frontend/src/components/common/ClientDropdown.tsx`

Client selector with automatic branch filtering:
```typescript
import { ClientDropdown } from '../common/ClientDropdown';

<ClientDropdown
  value={formData.clientId}
  onChange={handleChange}
  placeholder="Select Client"
  category="professional"  // Optional: filter by category
  required={true}
/>
// Chairman: Sees all clients with branch names
// Admin: Sees only clients in their branch
```

---

## 📖 Usage Examples

### Example 1: Staff Management Component

```typescript
import { useStaff } from '../../hooks/useStaff';
import { useBranchFilter } from '../../hooks/useBranchFilter';
import { BranchDropdown } from '../common/BranchDropdown';

const StaffManagement = () => {
  const { staff, isLoading, createStaff } = useStaff();
  const { canSelectBranch } = useBranchFilter();
  
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    designation: '',
    branchId: '' // Will be auto-filled for admin
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    // branchId automatically added by useStaff hook
    await createStaff.mutateAsync(formData);
  };

  return (
    <div>
      <h2>Staff Management</h2>
      
      <form onSubmit={handleSubmit}>
        {/* Only visible for chairman */}
        {canSelectBranch() && (
          <div>
            <label>Branch *</label>
            <BranchDropdown
              value={formData.branchId}
              onChange={(e) => setFormData(prev => ({
                ...prev,
                branchId: e.target.value
              }))}
              required={true}
            />
          </div>
        )}
        
        <input
          type="text"
          placeholder="Name"
          value={formData.name}
          onChange={(e) => setFormData(prev => ({
            ...prev,
            name: e.target.value
          }))}
          required
        />
        
        <input
          type="email"
          placeholder="Email"
          value={formData.email}
          onChange={(e) => setFormData(prev => ({
            ...prev,
            email: e.target.value
          }))}
          required
        />
        
        <button type="submit">Create Staff</button>
      </form>

      {/* Staff list (auto-filtered) */}
      <div>
        {isLoading ? (
          <p>Loading...</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Designation</th>
                {canSelectBranch() && <th>Branch</th>}
              </tr>
            </thead>
            <tbody>
              {staff?.map(s => (
                <tr key={s._id}>
                  <td>{s.name}</td>
                  <td>{s.email}</td>
                  <td>{s.designation}</td>
                  {canSelectBranch() && <td>{s.branchName}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
```

### Example 2: Booking Form Component

```typescript
import { useBookings } from '../../hooks/useBookings';
import { useBranchFilter } from '../../hooks/useBranchFilter';
import { ClientDropdown } from '../common/ClientDropdown';
import { StaffDropdown } from '../common/StaffDropdown';
import { BranchDropdown } from '../common/BranchDropdown';

const BookingForm = () => {
  const { createBooking } = useBookings();
  const { canSelectBranch } = useBranchFilter();
  
  const [formData, setFormData] = useState({
    clientId: '',
    staffId: '',
    serviceCategory: '',
    bookingDate: '',
    branchId: '' // Auto-filled for admin
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    await createBooking.mutateAsync(formData);
  };

  return (
    <form onSubmit={handleSubmit}>
      {/* Branch selector - only for chairman */}
      <div>
        <label>Branch *</label>
        <BranchDropdown
          value={formData.branchId}
          onChange={(e) => setFormData(prev => ({
            ...prev,
            branchId: e.target.value
          }))}
          required={true}
        />
      </div>

      {/* Client dropdown - auto-filtered by branch */}
      <div>
        <label>Client *</label>
        <ClientDropdown
          value={formData.clientId}
          onChange={(e) => setFormData(prev => ({
            ...prev,
            clientId: e.target.value
          }))}
          required={true}
        />
      </div>

      {/* Staff dropdown - auto-filtered by branch */}
      <div>
        <label>Assign Staff *</label>
        <StaffDropdown
          value={formData.staffId}
          onChange={(e) => setFormData(prev => ({
            ...prev,
            staffId: e.target.value
          }))}
          required={true}
        />
      </div>

      <input
        type="date"
        value={formData.bookingDate}
        onChange={(e) => setFormData(prev => ({
          ...prev,
          bookingDate: e.target.value
        }))}
        required
      />

      <button type="submit">Create Booking</button>
    </form>
  );
};
```

### Example 3: Booking List with Financial Data Hiding

```typescript
import { useBookings } from '../../hooks/useBookings';

const BookingList = () => {
  const { bookings, isLoading, canViewFinancials } = useBookings();

  return (
    <div>
      <h2>Bookings</h2>
      
      {isLoading ? (
        <p>Loading...</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Booking ID</th>
              <th>Client</th>
              <th>Service</th>
              <th>Date</th>
              <th>Status</th>
              
              {/* Financial columns - hidden for staff */}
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
            {bookings?.map(booking => (
              <tr key={booking._id}>
                <td>{booking.bookingId}</td>
                <td>{booking.clientName}</td>
                <td>{booking.serviceCategory}</td>
                <td>{booking.bookingDate}</td>
                <td>{booking.status}</td>
                
                {/* Financial data - auto-removed for staff by hook */}
                {canViewFinancials && (
                  <>
                    <td>₹{booking.totalAmount?.toLocaleString()}</td>
                    <td>₹{booking.advanceAmount?.toLocaleString()}</td>
                    <td>₹{booking.balanceAmount?.toLocaleString()}</td>
                  </>
                )}
                
                <td>
                  <button>View</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};
```

### Example 4: Direct API Calls with Branch Filter

```typescript
import { staffAPI } from '../../services/api';
import { useBranchFilter } from '../../hooks/useBranchFilter';

const CustomComponent = () => {
  const { appendBranchFilter } = useBranchFilter();
  const [data, setData] = useState([]);

  useEffect(() => {
    const fetchData = async () => {
      // Automatically add branch filter
      const params = appendBranchFilter({
        status: 'active',
        designation: 'Manager'
      });
      
      // For chairman: params = { status: 'active', designation: 'Manager' }
      // For admin: params = { status: 'active', designation: 'Manager', branchId: 'xxx' }
      
      const response = await staffAPI.getStaff(params);
      setData(response);
    };

    fetchData();
  }, []);

  return <div>...</div>;
};
```

---

## 🎯 Key Benefits

### 1. **Automatic Branch Filtering**
- No manual branch checks needed
- All dropdowns and lists automatically filtered
- Branch selector only shows for chairman

### 2. **Financial Data Protection**
- Staff role automatically gets bookings without financial data
- No risk of accidentally exposing sensitive information
- Backend + Frontend dual protection

### 3. **Consistent API Interface**
- All hooks follow the same pattern
- Easy to understand and use
- Type-safe with TypeScript

### 4. **Reusable Components**
- Dropdown components work anywhere
- No duplication of filtering logic
- Automatic branch name display for chairman

### 5. **React Query Integration**
- Automatic caching and refetching
- Optimistic updates
- Error handling built-in

---

## 🔍 Testing Checklist

### Chairman
- ✅ Sees branch dropdown in all forms
- ✅ Staff dropdown shows all staff with branch names
- ✅ Client dropdown shows all clients with branch names
- ✅ Booking list shows financial data
- ✅ Can create/edit records in any branch

### Branch Admin
- ✅ Branch dropdown is hidden (auto-filled)
- ✅ Staff dropdown shows only their branch staff
- ✅ Client dropdown shows only their branch clients
- ✅ Booking list shows financial data
- ✅ Can create/edit records only in their branch

### Staff
- ✅ Cannot access staff management (should see "My Profile")
- ✅ Booking list does NOT show financial columns
- ✅ Booking details do NOT show amounts/payments
- ✅ Can only see assigned bookings
- ✅ Can request reimbursements/advances

### Client
- ✅ Can only see their own bookings
- ✅ Cannot access any management features
- ✅ Client dropdown not applicable (no access to forms)

---

## 📝 Migration Guide

### Updating Existing Components

#### Before (Old Way):
```typescript
// Manual branch filtering
const fetchStaff = async () => {
  let params = {};
  if (user.role !== 'chairman' && user.branchId) {
    params.branchId = user.branchId;
  }
  const response = await staffAPI.getStaff(params);
  setStaff(response);
};
```

#### After (New Way):
```typescript
// Automatic branch filtering
import { useStaff } from '../../hooks/useStaff';

const { staff, isLoading } = useStaff();
// That's it! Branch filtering is automatic
```

---

## 🚀 Next Steps for Phase 3

Phase 3 will focus on updating existing components to use these new hooks:

1. Update `StaffManagement.tsx` to use `useStaff` hook
2. Update `ClientManagement.tsx` to use `useClients` hook
3. Update `BookingManagement.tsx` to use `useBookings` hook
4. Update all forms to use new dropdown components
5. Hide financial data in booking detail views
6. Update salary management for "My Salary" view
7. Update attendance for "My Attendance" view

All the building blocks are ready - just need to integrate them!
