import { requireAuth } from "../auth.js";
import { mountCrud } from "./_crud.js";
import { audit } from "../lib/audit.js";
import { addDays, todayISO } from "../lib/dates.js";
import { csvResponse, flash } from "./_helpers.js";
import { rupeesToPaise } from "../lib/money.js";

function rangeFromQuery(query) {
  const today = todayISO();
  return {
    from: String(query.from || addDays(today, -29)),
    to: String(query.to || today)
  };
}

export default function storeRoutes(app) {
  const db = () => app.locals.db;

  // ---------- Wallet ----------
  mountCrud(app, {
    listPath: "/fitness-center/category/category-list/",
    createPath: "/fitness-center/wallet-category/basic-information/",
    editBase: "/fitness-center/category/category-list",
    table: "wallet_categories",
    title: "Category List",
    singular: "Wallet category",
    description: "Categories for wallet activities such as personal training and add-on services.",
    searchColumns: ["name"],
    columns: [
      { key: "name", label: "Category name" },
      { key: "code", label: "Category code", value: (row) => `YD-${String(row.id).padStart(3, "0")}` },
      { key: "active", label: "Status", type: "boolean" },
      { key: "created_at", label: "Created", type: "date" }
    ],
    fields: [
      { name: "name", label: "Category name", required: true },
      { name: "active", label: "Active", type: "checkbox", default: 1, hint: "Available for wallet activities" }
    ]
  });

  mountCrud(app, {
    listPath: "/fitness-center/activity/activity-list/",
    createPath: "/fitness-center/activity/basic-information/",
    editBase: "/fitness-center/activity/activity-list",
    table: "wallet_activities",
    branchScoped: false,
    title: "My Activity Plans",
    singular: "Activity",
    description: "Pay-per-use activities that can be sold from the wallet.",
    searchColumns: ["name"],
    columns: [
      { key: "name", label: "Activity name" },
      { key: "code", label: "Activity code", value: (row) => `ACT-${String(row.id).padStart(3, "0")}` },
      { key: "category", label: "Category", value: (row) => db().prepare("SELECT name FROM wallet_categories WHERE id=?").get(row.category_id)?.name || "—" },
      { key: "price_paise", label: "Price", type: "money" },
      { key: "sessions", label: "Sessions" },
      { key: "active", label: "Status", type: "boolean" }
    ],
    fields: [
      { name: "name", label: "Activity name", required: true },
      { name: "category_id", label: "Activity category", type: "select", required: true, options: (database) => database.prepare("SELECT id AS value, name AS label FROM wallet_categories ORDER BY name").all() },
      { name: "price_paise", label: "Activity price (₹)", type: "money", required: true },
      { name: "sessions", label: "Sessions included", type: "number", default: 1 },
      { name: "active", label: "Active", type: "checkbox", default: 1, hint: "Available for sale" }
    ]
  });

  app.get("/fitness-center/activity/activity-traffic/", requireAuth, (req, res) => {
    const { from, to } = rangeFromQuery(req.query);
    const categoryId = Number(req.query.category) || 0;
    const where = ["t.client_id IN (SELECT id FROM clients WHERE branch_id=?)", "t.date BETWEEN ? AND ?"];
    const params = [req.user.branch_id, from, to];
    if (categoryId) { where.push("a.category_id=?"); params.push(categoryId); }
    const rows = db().prepare(
      `SELECT t.*, c.code AS client_code, c.first_name, c.last_name, c.phone,
        a.name AS activity_name, wc.name AS category_name
       FROM wallet_transactions t
       JOIN clients c ON c.id=t.client_id
       LEFT JOIN wallet_activities a ON a.id=t.activity_id
       LEFT JOIN wallet_categories wc ON wc.id=a.category_id
       WHERE ${where.join(" AND ")}
       ORDER BY t.date DESC, t.id DESC LIMIT 500`
    ).all(...params);
    const categories = db().prepare("SELECT * FROM wallet_categories ORDER BY name").all();
    const totals = {
      entries: rows.length,
      debit: rows.filter((r) => r.type === "debit").reduce((n, r) => n + r.amount_paise, 0),
      credit: rows.filter((r) => r.type === "credit").reduce((n, r) => n + r.amount_paise, 0)
    };
    res.render("pages/activity-traffic.ejs", { title: "Activity Traffic", rows, categories, categoryId, from, to, totals });
  });

  app.get("/fitness-center/activity/activity-register/", requireAuth, (req, res) => {
    const { from, to } = rangeFromQuery(req.query);
    const type = String(req.query.type || "");
    const search = String(req.query.q || "").trim();
    const where = ["c.branch_id=?", "t.date BETWEEN ? AND ?"];
    const params = [req.user.branch_id, from, to];
    if (type === "debit" || type === "credit") { where.push("t.type=?"); params.push(type); }
    if (search) {
      where.push("(c.first_name LIKE ? OR c.last_name LIKE ? OR c.phone LIKE ? OR a.name LIKE ?)");
      for (let i = 0; i < 4; i += 1) params.push(`%${search}%`);
    }
    const rows = db().prepare(
      `SELECT t.*, c.code AS client_code, c.first_name, c.last_name, c.phone,
        a.name AS activity_name, wc.name AS category_name
       FROM wallet_transactions t JOIN clients c ON c.id=t.client_id
       LEFT JOIN wallet_activities a ON a.id=t.activity_id
       LEFT JOIN wallet_categories wc ON wc.id=a.category_id
       WHERE ${where.join(" AND ")} ORDER BY t.date DESC, t.id DESC LIMIT 1000`
    ).all(...params);
    const activities = db().prepare(
      `SELECT a.*, wc.name AS category_name FROM wallet_activities a JOIN wallet_categories wc ON wc.id=a.category_id ORDER BY a.name`
    ).all();
    const clients = db().prepare("SELECT id, code, first_name, last_name FROM clients WHERE branch_id=? AND status!='deleted' ORDER BY first_name LIMIT 500").all(req.user.branch_id);
    if (String(req.query.format || "") === "csv") {
      return csvResponse(res, "wallet-register", [
        { key: "first_name", label: "Customer", value: (r) => [r.first_name, r.last_name].filter(Boolean).join(" ") },
        { key: "client_code", label: "Member code" },
        { key: "date", label: "Transaction date" },
        { key: "amount_paise", label: "Amount", type: "money" },
        { key: "type", label: "Type" },
        { key: "activity_name", label: "Activity" },
        { key: "category_name", label: "Category" },
        { key: "notes", label: "Notes" }
      ], rows, res);
    }
    res.render("pages/wallet-register.ejs", {
      title: "Wallet Register", rows, activities, clients, from, to, type, search, today: todayISO(),
      totals: {
        debit: rows.filter((r) => r.type === "debit").reduce((n, r) => n + r.amount_paise, 0),
        credit: rows.filter((r) => r.type === "credit").reduce((n, r) => n + r.amount_paise, 0)
      }
    });
  });

  app.post("/fitness-center/activity/activity-register/", requireAuth, (req, res) => {
    const clientId = Number(req.body.client_id) || 0;
    const activityId = Number(req.body.activity_id) || null;
    const amount = rupeesToPaise(req.body.amount);
    const type = req.body.type === "credit" ? "credit" : "debit";
    const date = String(req.body.date || todayISO());
    if (!clientId || amount <= 0) return res.redirect(flash("/fitness-center/activity/activity-register/", "Choose a member and enter an amount.", "error"));
    const client = db().prepare("SELECT id FROM clients WHERE id=? AND branch_id=?").get(clientId, req.user.branch_id);
    if (!client) return res.redirect(flash("/fitness-center/activity/activity-register/", "Member not found.", "error"));
    if (activityId && !db().prepare("SELECT id FROM wallet_activities WHERE id=?").get(activityId)) activityId = null;
    db().prepare("INSERT INTO wallet_transactions (client_id, activity_id, amount_paise, type, date, notes) VALUES (?, ?, ?, ?, ?, ?)").run(
      clientId, activityId, amount, type, date, String(req.body.notes || "").trim() || null
    );
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "wallet.transaction", entity: "wallet_transaction", details: { clientId, amount, type } });
    res.redirect(flash("/fitness-center/activity/activity-register/", "Wallet transaction recorded."));
  });

  // ---------- Stores ----------
  mountCrud(app, {
    listPath: "/ecommerce/store-list/",
    createPath: "/ecommerce/store/basic-information/",
    editBase: "/ecommerce/store-list",
    table: "stores",
    title: "Store List",
    singular: "Store",
    description: "Stores that sell products to members.",
    searchColumns: ["name", "description", "address"],
    columns: [
      { key: "code", label: "Store code", value: (row) => `Store-${String(row.id).padStart(3, "0")}` },
      { key: "name", label: "Store name" },
      { key: "description", label: "Description" },
      { key: "active", label: "Status", type: "boolean" }
    ],
    fields: [
      { name: "name", label: "Store name", required: true },
      { name: "description", label: "Tagline or description", type: "textarea" },
      { name: "address", label: "Address", type: "textarea" },
      { name: "phone", label: "Contact number" },
      { name: "email", label: "Email", type: "email" },
      { name: "active", label: "Active", type: "checkbox", default: 1, hint: "Open for orders" }
    ]
  });

  // ---------- Orders ----------
  app.get("/ecommerce/product-order-list/", requireAuth, (req, res) => {
    const { from, to } = rangeFromQuery(req.query);
    const paymentStatus = String(req.query.payment_status || "");
    const orderStatus = String(req.query.status || "");
    const search = String(req.query.q || "").trim();
    const where = ["s.branch_id=?", "substr(o.created_at,1,10) BETWEEN ? AND ?"];
    const params = [req.user.branch_id, from, to];
    if (paymentStatus) { where.push("o.payment_status=?"); params.push(paymentStatus); }
    if (orderStatus) { where.push("o.status=?"); params.push(orderStatus); }
    if (search) {
      where.push("(c.first_name LIKE ? OR c.last_name LIKE ? OR c.phone LIKE ? OR CAST(o.id AS TEXT) LIKE ?)");
      for (let i = 0; i < 4; i += 1) params.push(`%${search}%`);
    }
    const rows = db().prepare(
      `SELECT o.*, c.code AS client_code, c.first_name, c.last_name, c.phone, s.name AS store_name,
        (SELECT COALESCE(SUM(oi.qty),0) FROM order_items oi WHERE oi.order_id=o.id) AS item_count
       FROM orders o LEFT JOIN clients c ON c.id=o.client_id LEFT JOIN stores s ON s.id=o.store_id
       WHERE ${where.join(" AND ")} ORDER BY o.id DESC LIMIT 500`
    ).all(...params);
    if (String(req.query.format || "") === "csv") {
      return csvResponse(res, "orders", [
        { key: "first_name", label: "Customer", value: (r) => [r.first_name, r.last_name].filter(Boolean).join(" ") },
        { key: "id", label: "Order ID" },
        { key: "created_at", label: "Order date" },
        { key: "item_count", label: "Total items" },
        { key: "total_paise", label: "Total price", type: "money" },
        { key: "received_paise", label: "Received", type: "money" },
        { key: "balance", label: "Balance", type: "money", value: (r) => Math.max(0, r.total_paise - r.received_paise) },
        { key: "payment_type", label: "Payment type" },
        { key: "payment_status", label: "Payment status" },
        { key: "status", label: "Order status" }
      ], rows, res);
    }
    res.render("pages/orders.ejs", {
      title: "Client Orders", rows, from, to, paymentStatus, orderStatus, search,
      totals: {
        total: rows.reduce((n, r) => n + r.total_paise, 0),
        received: rows.reduce((n, r) => n + r.received_paise, 0)
      }
    });
  });

  app.get("/ecommerce/product-order-list/:id/", requireAuth, (req, res) => {
    const order = db().prepare(
      `SELECT o.*, c.code AS client_code, c.first_name, c.last_name, c.phone, c.email, s.name AS store_name
       FROM orders o LEFT JOIN clients c ON c.id=o.client_id LEFT JOIN stores s ON s.id=o.store_id
       WHERE o.id=? AND s.branch_id=?`
    ).get(req.params.id, req.user.branch_id);
    if (!order) return res.status(404).render("pages/error.ejs", { title: "Not found", message: "Order not found." });
    const items = db().prepare("SELECT oi.*, p.name FROM order_items oi LEFT JOIN products p ON p.id=oi.product_id WHERE oi.order_id=?").all(order.id);
    res.render("pages/order-view.ejs", { title: `Order #${order.id}`, order, items });
  });

  app.post("/ecommerce/product-order-list/:id/", requireAuth, (req, res) => {
    const order = db().prepare(
      "SELECT o.* FROM orders o JOIN stores s ON s.id=o.store_id WHERE o.id=? AND s.branch_id=?"
    ).get(req.params.id, req.user.branch_id);
    if (!order) return res.redirect(flash("/ecommerce/product-order-list/", "Order not found.", "error"));
    const status = ["pending", "confirmed", "collected", "cancelled"].includes(req.body.status) ? req.body.status : order.status;
    const paymentStatus = ["pending", "paid", "cancelled", "failed"].includes(req.body.payment_status) ? req.body.payment_status : order.payment_status;
    const paymentType = ["Online", "Cash", "Card", "UPI"].includes(req.body.payment_type) ? req.body.payment_type : order.payment_type;
    const received = Math.max(0, rupeesToPaise(req.body.received_amount));
    db().prepare("UPDATE orders SET status=?, payment_status=?, payment_type=?, received_paise=? WHERE id=?").run(
      status, paymentStatus, paymentType, received, order.id
    );
    audit(db(), { branchId: req.user.branch_id, userId: req.user.id, action: "order.update", entity: "order", entityId: order.id, details: { status, paymentStatus } });
    res.redirect(flash(`/ecommerce/product-order-list/${order.id}/`, "Order updated."));
  });
}
