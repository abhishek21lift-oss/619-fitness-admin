export function maintenanceMode(env = process.env) {
  return (req, res, next) => {
    if (env.MAINTENANCE_MODE !== "1") return next();
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    return res.status(503).json({
      error: {
        code: "MAINTENANCE",
        message: "Writes are paused for the migration. Try again shortly."
      }
    });
  };
}
