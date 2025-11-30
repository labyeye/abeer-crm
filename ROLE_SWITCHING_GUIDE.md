# Role-Based Access System - Implementation Guide

## Overview
This system allows staff members to have multiple roles (e.g., staff + chairman) and switch between them using a toggle button in the UI.

## Backend Changes

### 1. Staff Model (`backend/models/Staff.js`)
Added `additionalRoles` field to store elevated roles:
```javascript
additionalRoles: [{
  type: String,
  enum: ['chairman', 'company_admin', 'branch_head', 'admin'],
  trim: true
}]
```

### 2. Auth Controller (`backend/controller/authController.js`)
- **Updated `login`**: Now returns `availableRoles` array and `staffId` for staff users
- **Updated `getMe`**: Returns available roles information
- **Added `switchRole`**: New endpoint to switch between available roles

### 3. Auth Routes (`backend/routes/authRoutes.js`)
Added new route:
```javascript
router.post('/switch-role', protect, switchRole);
```

### 4. Staff Controller (`backend/controller/staffController.js`)
- **createStaff**: Now accepts `additionalRoles` array in request body
- **updateStaff**: Can update `additionalRoles` for existing staff

## Frontend Changes

### 1. Auth Context (`frontend/src/contexts/AuthContext.tsx`)
- Added `availableRoles` and `staffId` to User interface
- Added `switchRole` function to context
- Updated login to handle available roles

### 2. API Service (`frontend/src/services/api.ts`)
Added new API method:
```typescript
switchRole: async (newRole: string) => {
  const response = await api.post('/auth/switch-role', { newRole });
  return response.data;
}
```

### 3. Role Switcher Component (`frontend/src/components/common/RoleSwitcher.tsx`)
New component that displays:
- Current role badge with color coding
- Dropdown menu to switch between available roles
- Visual indicator (checkmark) for current role
- Automatic page reload after role switch

### 4. Header Component (`frontend/src/components/layout/Header.tsx`)
Added RoleSwitcher component to the header for easy access

## Usage

### For Admins/Chairman - Granting Multiple Roles to Staff

When creating or editing a staff member, include the `additionalRoles` field:

```javascript
// Example: Create staff with chairman role
const staffData = {
  name: "John Doe",
  email: "john@example.com",
  password: "password123",
  // ... other fields
  additionalRoles: ["chairman"] // Grant chairman access
};
```

### For Staff Users - Switching Roles

1. Log in as a staff member who has additional roles
2. Look for the role badge in the header (top-right)
3. Click the badge to see available roles
4. Select the role you want to switch to
5. The page will reload with the new role active

### Programmatically Adding Roles

Use the staff update API:
```javascript
// Update staff to add chairman role
PUT /api/staff/:staffId
{
  "additionalRoles": ["chairman"]
}
```

## Creating Chairman Accounts

### Option 1: Use the Creation Script
```bash
cd backend
node ./scripts/createChairmanUser.js --email=chairman@example.com --password=Secret123 --name="Chairman Name"
```

### Option 2: Create Staff with Chairman Role
1. Create a regular staff member
2. Update their record to include `additionalRoles: ["chairman"]`
3. They can now switch between staff and chairman roles

### Option 3: Use Mock Data
```bash
# Uses mockChairmanData.json
node ./scripts/createChairmanUser.js --email=chairman@example.com --password=Secret123! --name="Chairman Example"
```

## Role Colors

The system uses color-coded badges for different roles:
- **Staff**: Blue (`bg-blue-500`)
- **Chairman**: Purple (`bg-purple-600`)
- **Company Admin**: Indigo (`bg-indigo-600`)
- **Branch Head**: Teal (`bg-teal-600`)
- **Admin**: Orange (`bg-orange-500`)

## Security Notes

1. Only authenticated users can switch roles
2. Users can only switch to roles they've been granted
3. The backend validates role permissions on every request
4. JWT token is regenerated with the new role after switching
5. Old tokens become invalid after role switch

## Testing

### Test Role Switching
1. Create a staff member with additional roles:
```bash
POST /api/staff
{
  "name": "Test User",
  "email": "test@test.com",
  "password": "test123",
  "additionalRoles": ["chairman"],
  // ... other required fields
}
```

2. Login as that user
3. Verify `availableRoles` in the response
4. Use the UI to switch roles
5. Verify the new role is reflected in the dashboard

### API Testing
```bash
# Login
POST /api/auth/login
{
  "email": "test@test.com",
  "password": "test123"
}

# Switch Role
POST /api/auth/switch-role
Headers: { Authorization: "Bearer <token>" }
Body: { "newRole": "chairman" }

# Verify Role
GET /api/auth/me
Headers: { Authorization: "Bearer <token>" }
```

## Troubleshooting

### Role Switcher Not Showing
- Verify user has `availableRoles` array with length > 1
- Check browser console for errors
- Ensure RoleSwitcher component is imported in Header

### Role Switch Fails
- Check that the role is in the user's `availableRoles`
- Verify the staff record has the role in `additionalRoles`
- Check backend logs for validation errors

### Can't Create Chairman
- Use the creation script: `createChairmanUser.js`
- Ensure MongoDB connection is working
- Check `.env` file has `MONGO_URI` set

## Future Enhancements

Potential improvements:
1. Add role-based permissions at the component level
2. Add audit log for role switches
3. Add time-limited role assignments
4. Add approval workflow for role grants
5. Add role-specific dashboards
