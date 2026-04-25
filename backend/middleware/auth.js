const { verifyToken } = require("../config/jwt");
const User = require("../models/User");
const ErrorResponse = require("../utils/ErrorResponse");

exports.protect = async (req, res, next) => {
  let token;
  
  try {
    if (req.headers.authorization) {
      
      const parts = req.headers.authorization.split(/\s+/);
      if (parts.length === 2 && /^bearer$/i.test(parts[0])) {
        token = parts[1];
      }
    }

    
    if (!token && req.headers["x-access-token"])
      token = req.headers["x-access-token"];
    if (!token && req.query && req.query.token) token = req.query.token;
    if (!token && req.cookies && req.cookies.token) token = req.cookies.token;

    if (!token) {
      console.warn(
        `Auth protect: no token provided for ${req.method} ${req.originalUrl}`,
      );
      return next(
        new ErrorResponse("Not authorized to access this route", 401),
      );
    }

    const decoded = verifyToken(token);
    if (!decoded || !decoded.id) {
      console.warn("Auth protect: token decoded but missing id", { decoded });
      return next(
        new ErrorResponse("Not authorized to access this route", 401),
      );
    }

    req.user = await User.findById(decoded.id);

    if (!req.user) {
      
      const Client = require("../models/Client");
      const client = await Client.findById(decoded.id);
      if (client) {
        req.user = client;
        
        if (!req.user.role) req.user.role = "client";
      }
    }

    
    
    
    if (decoded.role && String(decoded.role).trim() !== "") {
      try {
        req.user.role = String(decoded.role).trim();
      } catch (e) {
        
      }
    }

    if (!req.user) {
      console.warn("Auth protect: user not found for token id", decoded.id);
      return next(
        new ErrorResponse("Not authorized to access this route", 401),
      );
    }

    next();
  } catch (err) {
    console.warn(
      "Auth protect: token verification failed",
      err && err.message ? err.message : err,
    );
    return next(new ErrorResponse("Not authorized to access this route", 401));
  }
};

exports.authorize = (...roles) => {
  return async (req, res, next) => {
    let freshUser = await User.findById(req.user._id);
    if (!freshUser) {
      const Client = require("../models/Client");
      freshUser = await Client.findById(req.user._id);
      if (freshUser && !freshUser.role) freshUser.role = "client";
    }

    if (!freshUser) {
      return next(new ErrorResponse("User not found", 401));
    }

    
    
    
    const runtimeRoleSource =
      req.user && req.user.role ? req.user.role : freshUser.role;

    const flattenRoles = (arr) => {
      const out = [];
      const helper = (v) => {
        if (Array.isArray(v)) return v.forEach(helper);
        if (v && typeof v === "object") {
          if (v.role) return helper(v.role);
          return out.push(String(v));
        }
        if (v !== undefined && v !== null) out.push(v);
      };
      helper(arr);
      return out;
    };

    const allowedInput = flattenRoles(roles.length === 1 ? roles[0] : roles);

    
    let normalizedRoles = Array.from(
      new Set(
        allowedInput.map((role) =>
          String(role || "")
            .trim()
            .toLowerCase(),
        ),
      ),
    );

    
    let userRoles = [];
    if (Array.isArray(runtimeRoleSource)) {
      userRoles = runtimeRoleSource
        .map((r) =>
          String(r || "")
            .trim()
            .toLowerCase(),
        )
        .filter(Boolean);
    } else {
      const raw = String(runtimeRoleSource || "")
        .trim()
        .toLowerCase();
      userRoles = raw
        ? raw
            .split(/[,\s|;]+/)
            .map((r) => r.trim())
            .filter(Boolean)
        : [];
    }
    
    const aliasMap = {
      company_admin: "admin",
      companny_admin: "admin", 
      branch_head: "admin",
      branch_admin: "admin",
      manager: "admin",
      branch_staff: "staff",
      branchadmin: "admin",
    };

    const equivalentMap = {};
    Object.entries(aliasMap).forEach(([alias, canonical]) => {
      equivalentMap[alias] = Array.from(new Set([alias, canonical]));
      equivalentMap[canonical] = Array.from(new Set([canonical, alias]));
    });

    const expandedAllowed = normalizedRoles.reduce((acc, r) => {
      acc.add(r);
      if (equivalentMap[r]) equivalentMap[r].forEach((x) => acc.add(x));
      return acc;
    }, new Set());

    
    const userEquivalents = new Set();
    userRoles.forEach((ur) => {
      userEquivalents.add(ur);
      if (equivalentMap[ur])
        equivalentMap[ur].forEach((x) => userEquivalents.add(x));
    });

    const intersection = Array.from(userEquivalents).filter((x) =>
      expandedAllowed.has(x),
    );
    if (intersection.length === 0) {
      console.warn("Authorization diagnostic:", {
        path: req.path,
        rolesParam: roles,
        allowedInput,
        userRoleRaw: freshUser.role,
        runtimeRole: req.user && req.user.role ? req.user.role : null,
        userRoles: userRoles,
        normalizedRoles,
        expandedAllowed: Array.from(expandedAllowed),
        userEquivalents: Array.from(userEquivalents),
      });
      return next(
        new ErrorResponse(
          `User role ${freshUser.role} is not authorized to access this route`,
          403,
        ),
      );
    }

    next();
  };
};


exports.isBranchAdmin = (req) => {
  const role = String(req.user.role || "")
    .trim()
    .toLowerCase();
  return (
    role === "admin" ||
    role === "branch_admin" ||
    role === "branch_head" ||
    role === "manager"
  );
};


exports.isStaff = (req) => {
  const role = String(req.user.role || "")
    .trim()
    .toLowerCase();
  return role === "staff" || role === "branch_staff";
};


exports.isClient = (req) => {
  const role = String(req.user.role || "")
    .trim()
    .toLowerCase();
  return role === "client";
};


exports.isChairman = (req) => {
  const role = String(req.user.role || "")
    .trim()
    .toLowerCase();
  return role === "chairman";
};


exports.getUserBranchId = async (req) => {
  const Branch = require("../models/Branch");

  
  if (exports.isChairman(req)) {
    return null; 
  }

  
  if (exports.isBranchAdmin(req)) {
    const branch = await Branch.findOne({ admin: req.user._id });
    return branch ? branch._id : null;
  }

  
  if (req.user.branch) {
    return req.user.branch;
  }

  return null;
};


exports.enforceBranchAccess = async (req, res, next) => {
  try {
    const branchId = await exports.getUserBranchId(req);

    
    if (exports.isChairman(req)) {
      req.userBranchId = null;
      return next();
    }

    if (!branchId) {
      return next(
        new ErrorResponse("Branch access not configured for this user", 403),
      );
    }

    
    req.userBranchId = branchId;
    next();
  } catch (err) {
    console.error("Branch access enforcement error:", err);
    return next(new ErrorResponse("Failed to verify branch access", 500));
  }
};
