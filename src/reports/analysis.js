export const ANALYSIS = [
  {
    path: "/gym-traffic/",
    title: "Traffic Analysis",
    description: "Daily check-ins and unique visitors for the selected period.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT substr(a.checkin_at,1,10) AS day, COUNT(*) AS checkins, COUNT(DISTINCT a.client_id) AS visitors
          FROM attendance a JOIN clients c ON c.id=a.client_id
          WHERE a.branch_id=? AND substr(a.checkin_at,1,10) BETWEEN ? AND ?
          GROUP BY day ORDER BY day DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "day", label: "Day", type: "date" }, { key: "checkins", label: "Check-ins" },
      { key: "visitors", label: "Unique visitors" },
      { key: "repeat_visits", label: "Repeat visits", value: (r) => r.checkins - r.visitors }
    ],
    summary(rows) {
      const total = rows.reduce((n, r) => n + r.checkins, 0);
      return [
        { label: "Check-ins", value: total },
        { label: "Days with traffic", value: rows.length },
        { label: "Average per day", value: rows.length ? (total / rows.length).toFixed(1) : "0" },
        { label: "Busiest day", value: rows.length ? rows.reduce((a, b) => (a.checkins >= b.checkins ? a : b)).day : "—" }
      ];
    }
  },
  {
    path: "/gym-members-report/",
    title: "Members Analysis",
    description: "Member mix by status and gender for the selected joining period.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT c.status, COALESCE(c.gender,'Other') AS gender, COUNT(*) AS members,
            SUM(CASE WHEN c.status='active' THEN 1 ELSE 0 END) AS active
          FROM clients c WHERE c.branch_id=? AND substr(c.created_at,1,10) BETWEEN ? AND ?
          GROUP BY c.status, gender ORDER BY members DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "status", label: "Member status", type: "badge" }, { key: "gender", label: "Gender" },
      { key: "members", label: "Members" }, { key: "active", label: "Active" }
    ],
    summary(rows) {
      return [
        { label: "Members joined", value: rows.reduce((n, r) => n + r.members, 0) },
        { label: "Active", value: rows.reduce((n, r) => n + r.active, 0) },
        { label: "Groups", value: rows.length }
      ];
    }
  },
  {
    path: "/gym-enquiry-report/",
    title: "Enquiry FollowUp Stage Analysis",
    description: "Follow-ups grouped by the enquiry stage and follow-up status.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT COALESCE(e.stage,'No enquiry') AS stage, f.status, COUNT(*) AS followups
          FROM followups f LEFT JOIN enquiries e ON e.id=f.enquiry_id
          WHERE f.branch_id=? AND f.due_date BETWEEN ? AND ?
          GROUP BY stage, f.status ORDER BY followups DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "stage", label: "Enquiry stage", type: "badge" }, { key: "status", label: "Follow-up status", type: "badge" },
      { key: "followups", label: "Follow-ups" }
    ],
    summary(rows) {
      return [
        { label: "Follow-ups", value: rows.reduce((n, r) => n + r.followups, 0) },
        { label: "Done", value: rows.filter((r) => r.status === "done").reduce((n, r) => n + r.followups, 0) },
        { label: "Open", value: rows.filter((r) => r.status === "open").reduce((n, r) => n + r.followups, 0) }
      ];
    }
  },
  {
    path: "/gym-collection-analysis/",
    title: "Collection Analysis",
    description: "Collections by payment mode for the selected period.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT p.mode, COUNT(*) AS receipts, SUM(p.amount_paise) AS collected,
            SUM(CASE WHEN p.status='cancelled' THEN p.amount_paise ELSE 0 END) AS cancelled
          FROM payments p WHERE p.branch_id=? AND substr(p.paid_at,1,10) BETWEEN ? AND ?
          GROUP BY p.mode ORDER BY collected DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "mode", label: "Payment mode" }, { key: "receipts", label: "Receipts" },
      { key: "collected", label: "Collected", type: "money" }, { key: "cancelled", label: "Cancelled", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Receipts", value: rows.reduce((n, r) => n + r.receipts, 0) },
        { label: "Collected", value: rows.reduce((n, r) => n + r.collected, 0), type: "money" },
        { label: "Modes used", value: rows.length }
      ];
    }
  },
  {
    path: "/gym-subscription-analysis/",
    title: "Subscriptions Analysis",
    description: "Subscriptions and sale value grouped by membership plan.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT pl.name AS plan_name, COUNT(s.id) AS subscriptions,
            SUM(CASE WHEN s.status='active' THEN 1 ELSE 0 END) AS active,
            SUM(s.total_amount_paise) AS value,
            SUM((SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.subscription_id=s.id AND p.status!='cancelled')) AS collected
          FROM subscriptions s JOIN membership_plans pl ON pl.id=s.plan_id
          WHERE s.branch_id=? AND s.start_date BETWEEN ? AND ?
          GROUP BY pl.id ORDER BY value DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "plan_name", label: "Plan" }, { key: "subscriptions", label: "Subscriptions" },
      { key: "active", label: "Active" }, { key: "value", label: "Sale value", type: "money" },
      { key: "collected", label: "Collected", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Subscriptions", value: rows.reduce((n, r) => n + r.subscriptions, 0) },
        { label: "Sale value", value: rows.reduce((n, r) => n + r.value, 0), type: "money" },
        { label: "Collected", value: rows.reduce((n, r) => n + r.collected, 0), type: "money" }
      ];
    }
  },
  {
    path: "/followup-analysis/",
    title: "Follow up Analysis",
    description: "Follow-up workload and completion by assigned staff member.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT COALESCE(u.name,'Unassigned') AS staff, COUNT(*) AS followups,
            SUM(CASE WHEN f.status='done' THEN 1 ELSE 0 END) AS done,
            SUM(CASE WHEN f.status='open' THEN 1 ELSE 0 END) AS open
          FROM followups f LEFT JOIN users u ON u.id=f.assigned_to
          WHERE f.branch_id=? AND f.due_date BETWEEN ? AND ?
          GROUP BY u.id ORDER BY followups DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "staff", label: "Staff" }, { key: "followups", label: "Follow-ups" },
      { key: "done", label: "Done" }, { key: "open", label: "Open" },
      { key: "completion", label: "Completion", type: "percent", value: (r) => (r.followups ? Math.round((r.done / r.followups) * 100) : 0) }
    ],
    summary(rows) {
      const total = rows.reduce((n, r) => n + r.followups, 0);
      const done = rows.reduce((n, r) => n + r.done, 0);
      return [
        { label: "Follow-ups", value: total },
        { label: "Done", value: done },
        { label: "Completion", value: total ? `${Math.round((done / total) * 100)}%` : "—" }
      ];
    }
  },
  {
    path: "/conversion-analysis/",
    title: "Conversion Analysis",
    description: "Enquiry conversion by lead source.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT COALESCE(e.source_enquiry,'Unknown') AS source, COUNT(*) AS enquiries,
            SUM(CASE WHEN e.status='converted' THEN 1 ELSE 0 END) AS converted
          FROM enquiries e WHERE e.branch_id=? AND e.date BETWEEN ? AND ?
          GROUP BY source ORDER BY enquiries DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "source", label: "Lead source" }, { key: "enquiries", label: "Enquiries" },
      { key: "converted", label: "Converted" },
      { key: "rate", label: "Conversion", type: "percent", value: (r) => (r.enquiries ? Math.round((r.converted / r.enquiries) * 100) : 0) }
    ],
    summary(rows) {
      const total = rows.reduce((n, r) => n + r.enquiries, 0);
      const converted = rows.reduce((n, r) => n + r.converted, 0);
      return [
        { label: "Enquiries", value: total },
        { label: "Converted", value: converted },
        { label: "Conversion", value: total ? `${Math.round((converted / total) * 100)}%` : "—" }
      ];
    }
  },
  {
    path: "/enquiry-analysis/",
    title: "Enquiry Analysis",
    description: "Enquiries grouped by pipeline stage and status.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT e.stage, e.status, COUNT(*) AS enquiries, SUM(e.expected_value_paise) AS expected
          FROM enquiries e WHERE e.branch_id=? AND e.date BETWEEN ? AND ?
          GROUP BY e.stage, e.status ORDER BY enquiries DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "stage", label: "Stage", type: "badge" }, { key: "status", label: "Status", type: "badge" },
      { key: "enquiries", label: "Enquiries" }, { key: "expected", label: "Expected value", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Enquiries", value: rows.reduce((n, r) => n + r.enquiries, 0) },
        { label: "Expected value", value: rows.reduce((n, r) => n + r.expected, 0), type: "money" },
        { label: "Stages", value: new Set(rows.map((r) => r.stage)).size }
      ];
    }
  },
  {
    path: "/staff-conversion-analysis/",
    title: "Enquiry Conversion Report",
    description: "Enquiry conversion by the staff member handling it.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT COALESCE(u.name,'Unassigned') AS staff, COUNT(*) AS enquiries,
            SUM(CASE WHEN e.status='converted' THEN 1 ELSE 0 END) AS converted
          FROM enquiries e LEFT JOIN users u ON u.id=e.handled_by
          WHERE e.branch_id=? AND e.date BETWEEN ? AND ?
          GROUP BY u.id ORDER BY enquiries DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "staff", label: "Staff" }, { key: "enquiries", label: "Enquiries" },
      { key: "converted", label: "Converted" },
      { key: "rate", label: "Conversion", type: "percent", value: (r) => (r.enquiries ? Math.round((r.converted / r.enquiries) * 100) : 0) }
    ],
    summary(rows) {
      const total = rows.reduce((n, r) => n + r.enquiries, 0);
      const converted = rows.reduce((n, r) => n + r.converted, 0);
      return [
        { label: "Enquiries", value: total },
        { label: "Converted", value: converted },
        { label: "Conversion", value: total ? `${Math.round((converted / total) * 100)}%` : "—" }
      ];
    }
  },
  {
    path: "/gym-expense-analysis/",
    title: "Expense Analysis",
    description: "Expenses grouped by category for the selected period.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT category, COUNT(*) AS entries, SUM(amount_paise) AS total
          FROM expenses WHERE branch_id=? AND date BETWEEN ? AND ?
          GROUP BY category ORDER BY total DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "category", label: "Category" }, { key: "entries", label: "Entries" },
      { key: "total", label: "Amount", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Expenses", value: rows.reduce((n, r) => n + r.total, 0), type: "money" },
        { label: "Entries", value: rows.reduce((n, r) => n + r.entries, 0) },
        { label: "Top category", value: rows[0]?.category || "—" }
      ];
    }
  },
  {
    path: "/profit-loss-analysis/",
    title: "Profit & Loss Analysis",
    description: "Collected receipts against recorded expenses, month by month.",
    range: "all",
    build({ branchId, from, to }) {
      return {
        sql: `WITH months AS (
            SELECT substr(paid_at,1,7) AS month, SUM(amount_paise) AS collected
            FROM payments WHERE branch_id=? AND status='paid' AND substr(paid_at,1,10) BETWEEN ? AND ? GROUP BY month
          ), spend AS (
            SELECT substr(date,1,7) AS month, SUM(amount_paise) AS expenses
            FROM expenses WHERE branch_id=? AND date BETWEEN ? AND ? GROUP BY month
          )
          SELECT months.month, months.collected, COALESCE(spend.expenses,0) AS expenses
          FROM months LEFT JOIN spend ON spend.month=months.month
          UNION
          SELECT spend.month, COALESCE(months.collected,0), spend.expenses
          FROM spend LEFT JOIN months ON months.month=spend.month WHERE months.month IS NULL
          ORDER BY 1 DESC`,
        params: [branchId, from, to, branchId, from, to]
      };
    },
    columns: [
      { key: "month", label: "Month" }, { key: "collected", label: "Collected", type: "money" },
      { key: "expenses", label: "Expenses", type: "money" },
      { key: "profit", label: "Profit", type: "money", value: (r) => r.collected - r.expenses }
    ],
    summary(rows) {
      const collected = rows.reduce((n, r) => n + r.collected, 0);
      const expenses = rows.reduce((n, r) => n + r.expenses, 0);
      return [
        { label: "Collected", value: collected, type: "money" },
        { label: "Expenses", value: expenses, type: "money" },
        { label: "Profit", value: collected - expenses, type: "money" },
        { label: "Margin", value: collected ? `${Math.round(((collected - expenses) / collected) * 100)}%` : "—" }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/customers/payments-graph/",
    title: "Billing Analysis",
    description: "Daily billed receipts for the selected period.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT substr(p.paid_at,1,10) AS day, COUNT(*) AS receipts, SUM(p.amount_paise) AS collected,
            SUM(p.total_paise) AS billed
          FROM payments p WHERE p.branch_id=? AND p.status='paid' AND substr(p.paid_at,1,10) BETWEEN ? AND ?
          GROUP BY day ORDER BY day DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "day", label: "Day", type: "date" }, { key: "receipts", label: "Receipts" },
      { key: "collected", label: "Collected", type: "money" }, { key: "billed", label: "Billed", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Receipts", value: rows.reduce((n, r) => n + r.receipts, 0) },
        { label: "Collected", value: rows.reduce((n, r) => n + r.collected, 0), type: "money" },
        { label: "Billed", value: rows.reduce((n, r) => n + r.billed, 0), type: "money" }
      ];
    }
  },
  {
    path: "/sales-leaderboard/",
    title: "Sales Leaderboard",
    description: "Receipts entered by each staff member.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT COALESCE(u.name,'System') AS staff, COUNT(p.id) AS receipts, SUM(p.amount_paise) AS collected
          FROM payments p LEFT JOIN users u ON u.id=p.created_by
          WHERE p.branch_id=? AND p.status='paid' AND substr(p.paid_at,1,10) BETWEEN ? AND ?
          GROUP BY u.id ORDER BY collected DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "staff", label: "Staff" }, { key: "receipts", label: "Receipts" },
      { key: "collected", label: "Collected", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Top seller", value: rows[0]?.staff || "—" },
        { label: "Receipts", value: rows.reduce((n, r) => n + r.receipts, 0) },
        { label: "Collected", value: rows.reduce((n, r) => n + r.collected, 0), type: "money" }
      ];
    }
  },
  {
    path: "/daily-collection-analysis/",
    title: "Daily Collection Analysis",
    description: "Collections, cancellations and receipt count by day.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT substr(paid_at,1,10) AS day, COUNT(*) AS receipts,
            SUM(CASE WHEN status='paid' THEN amount_paise ELSE 0 END) AS collected,
            SUM(CASE WHEN status='cancelled' THEN amount_paise ELSE 0 END) AS cancelled
          FROM payments WHERE branch_id=? AND substr(paid_at,1,10) BETWEEN ? AND ?
          GROUP BY day ORDER BY day DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "day", label: "Day", type: "date" }, { key: "receipts", label: "Receipts" },
      { key: "collected", label: "Collected", type: "money" }, { key: "cancelled", label: "Cancelled", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Collected", value: rows.reduce((n, r) => n + r.collected, 0), type: "money" },
        { label: "Cancelled", value: rows.reduce((n, r) => n + r.cancelled, 0), type: "money" },
        { label: "Days", value: rows.length }
      ];
    }
  },
  {
    path: "/pt-analysis/",
    title: "PT Analysis",
    description: "Personal-training sessions and ratings by trainer.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT COALESCE(u.name,'Unassigned') AS trainer, COUNT(*) AS sessions,
            ROUND(AVG(sf.rating),1) AS avg_rating,
            SUM(CASE WHEN sf.status='open' THEN 1 ELSE 0 END) AS open,
            SUM(CASE WHEN sf.status='closed' THEN 1 ELSE 0 END) AS closed
          FROM session_feedback sf JOIN clients c ON c.id=sf.client_id LEFT JOIN users u ON u.id=sf.trainer_id
          WHERE c.branch_id=? AND substr(sf.created_at,1,10) BETWEEN ? AND ?
          GROUP BY u.id ORDER BY sessions DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "trainer", label: "Trainer" }, { key: "sessions", label: "Sessions" },
      { key: "avg_rating", label: "Average rating" }, { key: "open", label: "Open" }, { key: "closed", label: "Closed" }
    ],
    summary(rows) {
      return [
        { label: "Sessions", value: rows.reduce((n, r) => n + r.sessions, 0) },
        { label: "Trainers", value: rows.length },
        { label: "Open requests", value: rows.reduce((n, r) => n + r.open, 0) }
      ];
    }
  },
  {
    path: "/tr-sales-leaderboard/",
    title: "Leaderboard",
    description: "Members and sale value attributed to each trainer.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT u.name AS trainer, COUNT(DISTINCT s.client_id) AS clients, COUNT(s.id) AS subscriptions,
            SUM(s.total_amount_paise) AS value
          FROM subscriptions s JOIN users u ON u.id=s.trainer_id
          WHERE s.branch_id=? AND s.start_date BETWEEN ? AND ?
          GROUP BY u.id ORDER BY value DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "trainer", label: "Trainer" }, { key: "clients", label: "Members" },
      { key: "subscriptions", label: "Subscriptions" }, { key: "value", label: "Sale value", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Top trainer", value: rows[0]?.trainer || "—" },
        { label: "Subscriptions", value: rows.reduce((n, r) => n + r.subscriptions, 0) },
        { label: "Sale value", value: rows.reduce((n, r) => n + r.value, 0), type: "money" }
      ];
    }
  },
  {
    path: "/revenue-forecast/",
    title: "Revenue Forecast",
    description: "Renewal value expected when active memberships end in the next 90 days.",
    range: "future",
    span: 90,
    build({ branchId, from, to }) {
      return {
        sql: `SELECT substr(s.end_date,1,7) AS month, COUNT(*) AS expiring,
            SUM(s.total_amount_paise) AS expected,
            SUM(CASE WHEN s.payment_status!='paid' THEN s.total_amount_paise ELSE 0 END) AS pending
          FROM subscriptions s
          WHERE s.branch_id=? AND s.status='active' AND s.end_date BETWEEN ? AND ?
          GROUP BY month ORDER BY month`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "month", label: "Month" }, { key: "expiring", label: "Expiring memberships" },
      { key: "expected", label: "Renewal value", type: "money" }, { key: "pending", label: "Unpaid value", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Expected renewals", value: rows.reduce((n, r) => n + r.expiring, 0) },
        { label: "Forecast value", value: rows.reduce((n, r) => n + r.expected, 0), type: "money" },
        { label: "Unpaid value", value: rows.reduce((n, r) => n + r.pending, 0), type: "money" }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/measurement_list/",
    title: "Weight Loss Analysis",
    description: "Recorded before-and-after transformations.",
    range: "all",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT c.id AS client_id, c.code AS client_code, c.first_name, c.last_name, c.phone,
            u.name AS trainer_name, tr.weight_before, tr.weight_after, tr.notes, tr.created_at
          FROM transformation_records tr JOIN clients c ON c.id=tr.client_id LEFT JOIN users u ON u.id=tr.trainer_id
          WHERE c.branch_id=? AND substr(tr.created_at,1,10) BETWEEN ? AND ?
          ORDER BY tr.created_at DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "client", label: "Member", type: "client" }, { key: "trainer_name", label: "Trainer" },
      { key: "weight_before", label: "Before" }, { key: "weight_after", label: "After" },
      { key: "notes", label: "Notes" }, { key: "created_at", label: "Recorded", type: "date" }
    ],
    summary(rows) {
      return [
        { label: "Transformations", value: rows.length },
        { label: "Members", value: new Set(rows.map((r) => r.client_id)).size },
        { label: "Trainers", value: new Set(rows.map((r) => r.trainer_name).filter(Boolean)).size }
      ];
    }
  },
  {
    path: "/lead-source-analysis/",
    title: "Lead Source Analysis",
    description: "Enquiry volume and expected value by lead source.",
    build({ branchId, from, to }) {
      return {
        sql: `SELECT COALESCE(e.source_enquiry,'Unknown') AS source, COUNT(*) AS enquiries,
            SUM(CASE WHEN e.status='converted' THEN 1 ELSE 0 END) AS converted,
            SUM(e.expected_value_paise) AS expected
          FROM enquiries e WHERE e.branch_id=? AND e.date BETWEEN ? AND ?
          GROUP BY source ORDER BY enquiries DESC`,
        params: [branchId, from, to]
      };
    },
    columns: [
      { key: "source", label: "Lead source" }, { key: "enquiries", label: "Enquiries" },
      { key: "converted", label: "Converted" }, { key: "expected", label: "Expected value", type: "money" }
    ],
    summary(rows) {
      return [
        { label: "Enquiries", value: rows.reduce((n, r) => n + r.enquiries, 0) },
        { label: "Converted", value: rows.reduce((n, r) => n + r.converted, 0) },
        { label: "Sources", value: rows.length }
      ];
    }
  },
  {
    path: "/merchant/fitness-center/multi-branch-analysis/",
    title: "Branch Analysis",
    description: "Members, subscriptions, collections and expenses by branch.",
    build({ from, to }) {
      return {
        sql: `SELECT b.id, b.name,
            (SELECT COUNT(*) FROM clients c WHERE c.branch_id=b.id) AS members,
            (SELECT COUNT(*) FROM subscriptions s WHERE s.branch_id=b.id AND s.status='active') AS active_subs,
            (SELECT COALESCE(SUM(p.amount_paise),0) FROM payments p WHERE p.branch_id=b.id AND p.status='paid' AND substr(p.paid_at,1,10) BETWEEN ? AND ?) AS collected,
            (SELECT COALESCE(SUM(e.amount_paise),0) FROM expenses e WHERE e.branch_id=b.id AND e.date BETWEEN ? AND ?) AS expenses
          FROM branches b ORDER BY b.name`,
        params: [from, to, from, to]
      };
    },
    columns: [
      { key: "name", label: "Branch" }, { key: "members", label: "Members" },
      { key: "active_subs", label: "Active subscriptions" }, { key: "collected", label: "Collected", type: "money" },
      { key: "expenses", label: "Expenses", type: "money" },
      { key: "profit", label: "Net", type: "money", value: (r) => r.collected - r.expenses }
    ],
    summary(rows) {
      return [
        { label: "Branches", value: rows.length },
        { label: "Members", value: rows.reduce((n, r) => n + r.members, 0) },
        { label: "Collected", value: rows.reduce((n, r) => n + r.collected, 0), type: "money" }
      ];
    }
  }
];

export const ANALYSIS_MAP = new Map(ANALYSIS.map((def) => [def.path, def]));
