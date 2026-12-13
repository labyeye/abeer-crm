const ActivityLog = require("../models/ActivityLog");

// Webhooks and background pings aren't user activity.
const SKIP =
  /\/whatsapp\/webhook|\/location|\/track|\/heartbeat|\/activity-logs|\/notifications/;
const SENSITIVE = /pass|token|secret|otp/i;
const ID = /^[0-9a-f]{24}$/i;
const VERB = {
  POST: "create",
  PUT: "update",
  PATCH: "update",
  DELETE: "delete",
};
const PAST = {
  create: "created",
  update: "updated",
  delete: "deleted",
  action: "ran an action on",
};

/**
 * Records every write request (POST/PUT/PATCH/DELETE) plus logins/logouts:
 * who, what, which record, when, from where. Runs on response finish so the
 * authenticated user (set by `protect` per-route) and status are known.
 */
module.exports = (req, res, next) => {
  const verb = VERB[req.method];
  const url = req.originalUrl.split("?")[0];
  if (!verb || !url.startsWith("/api/") || SKIP.test(url)) return next();

  let body;
  const json = res.json.bind(res);
  res.json = (b) => ((body = b), json(b));

  res.on("finish", async () => {
    try {
      const segs = url
        .replace(/^\/api\//, "")
        .split("/")
        .filter(Boolean);
      const isLogin = segs[0] === "auth" && segs[1] === "login";
      const isLogout = segs[0] === "auth" && segs[1] === "logout";
      const u = req.user;
      if (!u && !isLogin) return; // unauthenticated noise

      const entityId = segs.find((s) => ID.test(s));
      const entity = (segs.find((s) => !ID.test(s)) || "record").replace(
        /-/g,
        " ",
      );
      let action = verb === "create" && entityId ? "action" : verb;
      if (isLogin) action = res.statusCode < 400 ? "login" : "login_failed";
      if (isLogout) action = "logout";

      const d = body?.data && typeof body.data === "object" ? body.data : {};
      const label =
        d.name ||
        d.bookingNumber ||
        d.title ||
        d.invoiceNumber ||
        d.receiptNumber ||
        d.code ||
        undefined;
      const fields = Object.keys(req.body || {})
        .filter((k) => !SENSITIVE.test(k))
        .slice(0, 25);

      let userName = u?.name;
      let role = u?.role;
      let userId = u?._id;
      const email = u?.email || req.body?.email;
      if (isLogin && !u && req.body?.email) {
        const found = await require("../models/User")
          .findOne({ email: req.body.email })
          .select("name role");
        userName = found?.name || req.body.email;
        role = found?.role;
        userId = found?._id;
      }
      if (isLogin && res.statusCode < 400) {
        userName = body?.user?.name || body?.data?.user?.name || userName;
        role = body?.user?.role || body?.data?.user?.role || role;
        userId = body?.user?._id || body?.user?.id || userId;
      }

      const who = userName || email || "Someone";
      const summary = isLogin
        ? `${who} ${res.statusCode < 400 ? "logged in" : "failed to log in"}`
        : isLogout
          ? `${who} logged out`
          : `${who} ${PAST[action] || action} ${entity}${label ? ` "${label}"` : ""}${res.statusCode >= 400 ? " (failed)" : ""}`;

      await ActivityLog.create({
        user: userId,
        userName,
        userEmail: email,
        role,
        branch: u?.branch || u?.branchId || undefined,
        action,
        entity,
        entityId,
        label,
        summary,
        method: req.method,
        path: url,
        statusCode: res.statusCode,
        success: res.statusCode < 400,
        fields,
        ip: (req.headers["x-forwarded-for"] || req.ip || "")
          .toString()
          .split(",")[0]
          .trim(),
        userAgent: req.headers["user-agent"],
      });
    } catch (e) {
      console.error("[ActivityLog] failed to record:", e.message);
    }
  });
  next();
};
