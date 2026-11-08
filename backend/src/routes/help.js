import { requireAuth } from "../auth.js";

const TUTORIALS = [
  {
    title: "Set up your fitness center",
    minutes: 5,
    steps: [
      "Open Fitness Center → My Fitness Centers and confirm the name, address and contact details.",
      "Open Fitness Center Settings to choose app permissions, biometric options and dashboard preferences.",
      "Set invoice and receipt prefixes under Fitness Center Invoice Settings before recording the first payment.",
      "Add staff and trainers, then review their access under Staff Access Control."
    ]
  },
  {
    title: "Add a member and sell a membership",
    minutes: 6,
    steps: [
      "Use Members → Add Member for the full form, or Add Quick Member for a name and phone at the desk.",
      "A member without a plan stays an Enquiry. Assign a plan from the member profile or use Quick Billing.",
      "Pick the plan, start date, trainer and payment mode. The receipt is created at the same time.",
      "Print or download the receipt from the receipt page. The member becomes Active automatically."
    ]
  },
  {
    title: "Collect a payment or renewal",
    minutes: 4,
    steps: [
      "Open Memberships → Subscriptions and find the member, or search by mobile from the top bar.",
      "Use Renew on the member profile to add a new subscription period.",
      "Use Receive Payment for a balance payment. The receipt register updates immediately.",
      "Check Accounts → Balance Due Register to follow up on outstanding amounts."
    ]
  },
  {
    title: "Run attendance and classes",
    minutes: 5,
    steps: [
      "Open Attendance → Client Attendance and search the member to check them in.",
      "Batches & Classes → Class Calendar shows scheduled sessions. Open a session to book or cancel members.",
      "Use Class Attendance to mark who attended, and Waiting List to fill freed seats.",
      "The Check-ins Leaderboard shows the most consistent members for the month."
    ]
  },
  {
    title: "Use the local message outbox",
    minutes: 3,
    steps: [
      "Notification & WhatsApp → Notification queues an in-app message for a member group.",
      "WhatsApp Settings chooses which events create a message and stores the templates.",
      "Messages History shows every row and its status. Re-queue resets local status only.",
      "No SMS, WhatsApp, email or push provider is connected in this build, so nothing leaves the server."
    ]
  },
  {
    title: "Read your reports",
    minutes: 4,
    steps: [
      "Accounts contains receipt, subscription, tax, balance and payroll registers.",
      "Analysis contains traffic, collection, conversion and profit reports.",
      "Every register has a date range, search and CSV export.",
      "Figures come from the local database. Empty registers mean no matching records yet, not a failed report."
    ]
  }
];

const FAQ = [
  ["Why does a new member show as an Enquiry?", "A member becomes Active when a membership plan is assigned. Adding a name and phone alone keeps them in the enquiry pipeline so the front desk can follow up."],
  ["Where do receipts get their numbers?", "Receipt and invoice numbers come from the payment counter in the local database. Invoice Settings stores the preferred prefix, width and restart period for future numbering."],
  ["Can I delete a fitness center?", "This build does not delete branches because that would remove members, payments and attendance. Edit the branch details instead. A production deployment should archive a branch rather than delete it."],
  ["Why are messages marked queued?", "No external provider is configured. Queued means the row is saved locally and ready for a provider. It never means delivered."],
  ["How do I change the currency?", "Currency Setting saves the branch currency and tax percentage. Amounts are stored in paise. This build still formats totals in INR, so use the setting as a stored preference, not a live conversion."],
  ["How do I give a staff member access?", "Create the account under Staff → Add Staff Account, then open Staff Access Control and tick the areas they may use. Owners always have full access."],
  ["Can I import members?", "Member import is not part of this build. Add members individually or use the quick member form, then assign plans from Quick Billing."],
  ["Where is the data stored?", "In a local SQLite database at backend/data/ydl.sqlite. Back up that file to keep a copy of members, payments and attendance."],
  ["Why is a report empty?", "Reports only show records inside the selected date range. Widen the dates or clear the search. Registers that depend on a workflow stay empty until that workflow is used."],
  ["What happens when I deactivate a plan or service?", "It stays in historical receipts and subscriptions but is no longer offered for new sales. Existing members keep their current plan until it ends."]
];

export default function helpRoutes(app) {
  app.get("/all_tutorial_videos/", requireAuth, (req, res) => {
    res.render("pages/tutorials.ejs", { title: "Tutorial Videos", tutorials: TUTORIALS });
  });

  app.get("/admin_dashboard/", requireAuth, (req, res) => {
    res.render("pages/faq.ejs", { title: "Admin Dashboard FAQ's", faq: FAQ });
  });
}
