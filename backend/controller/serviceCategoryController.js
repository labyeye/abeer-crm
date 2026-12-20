const ServiceCategory = require("../models/ServiceCategory");

exports.getCategories = async (req, res, next) => {
  try {
    const userRole = String(req.user?.role || "")
      .trim()
      .toLowerCase();
    let query = {};

    if (
      userRole === "admin" ||
      userRole === "branch_admin" ||
      userRole === "manager"
    ) {
      const Branch = require("../models/Branch");
      const userBranch = await Branch.findOne({ admin: req.user._id });
      if (userBranch) {
        query.company = userBranch._id;
      }
    }

    const categories = await ServiceCategory.find(query).populate("createdBy", "name").sort({ name: 1 });
    res.json(categories);
  } catch (err) {
    next(err);
  }
};

exports.createCategory = async (req, res, next) => {
  try {
    const { name, types, type } = req.body;
    if (!name) return res.status(400).json({ message: "Name is required" });

    const userRole = String(req.user?.role || "")
      .trim()
      .toLowerCase();

    if (userRole === "staff") {
      return res
        .status(403)
        .json({ message: "Access denied: Staff cannot create categories" });
    }

    if (userRole === "client") {
      return res
        .status(403)
        .json({ message: "Access denied: Clients cannot create categories" });
    }

    let companyId = req.body.company;

    if (
      userRole === "admin" ||
      userRole === "branch_admin" ||
      userRole === "manager"
    ) {
      const Branch = require("../models/Branch");
      const userBranch = await Branch.findOne({ admin: req.user._id });
      if (userBranch) {
        companyId = userBranch._id;
      } else {
        return res
          .status(400)
          .json({ message: "Branch not found for admin user" });
      }
    }

    const normalizedTypes = Array.isArray(types)
      ? types.filter(Boolean)
      : type
        ? [type]
        : [];
    const cat = await ServiceCategory.create({
      name,
      types: normalizedTypes,
      type: type || normalizedTypes[0] || "",
      company: companyId,
      createdBy: req.user._id,
    });
    res.status(201).json(cat);
  } catch (err) {
    next(err);
  }
};

exports.updateCategory = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, types, type } = req.body;
    if (!id)
      return res.status(400).json({ message: "Category id is required" });
    if (!name) return res.status(400).json({ message: "Name is required" });

    const userRole = String(req.user?.role || "")
      .trim()
      .toLowerCase();

    if (userRole === "staff") {
      return res
        .status(403)
        .json({ message: "Access denied: Staff cannot update categories" });
    }

    if (userRole === "client") {
      return res
        .status(403)
        .json({ message: "Access denied: Clients cannot update categories" });
    }

    const category = await ServiceCategory.findById(id);
    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }

    if (
      userRole === "admin" ||
      userRole === "branch_admin" ||
      userRole === "manager"
    ) {
      const Branch = require("../models/Branch");
      const userBranch = await Branch.findOne({ admin: req.user._id });
      if (
        !userBranch ||
        category.company?.toString() !== userBranch._id.toString()
      ) {
        return res.status(403).json({
          message:
            "Access denied: You can only update categories in your branch",
        });
      }
    }

    const normalizedTypes = Array.isArray(types)
      ? types.filter(Boolean)
      : type
        ? [type]
        : [];
    const updated = await ServiceCategory.findByIdAndUpdate(
      id,
      { name, types: normalizedTypes, type: type || normalizedTypes[0] || "" },
      { new: true },
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
};

exports.deleteCategory = async (req, res, next) => {
  try {
    const { id } = req.params;

    const userRole = String(req.user?.role || "")
      .trim()
      .toLowerCase();

    if (userRole === "staff") {
      return res
        .status(403)
        .json({ message: "Access denied: Staff cannot delete categories" });
    }

    if (userRole === "client") {
      return res
        .status(403)
        .json({ message: "Access denied: Clients cannot delete categories" });
    }

    const category = await ServiceCategory.findById(id);
    if (!category) {
      return res.status(404).json({ message: "Category not found" });
    }

    if (
      userRole === "admin" ||
      userRole === "branch_admin" ||
      userRole === "manager"
    ) {
      const Branch = require("../models/Branch");
      const userBranch = await Branch.findOne({ admin: req.user._id });
      if (
        !userBranch ||
        category.company?.toString() !== userBranch._id.toString()
      ) {
        return res.status(403).json({
          message:
            "Access denied: You can only delete categories in your branch",
        });
      }
    }

    await ServiceCategory.findByIdAndDelete(id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};
