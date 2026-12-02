import {
  BarChart3, Bell, Building2, CalendarCheck, CalendarDays, Clock, CreditCard, Dumbbell,
  Fingerprint, GitBranch, HelpCircle, LayoutDashboard, MessageSquare, Receipt,
  Search, Settings, ShoppingBag, Smartphone, Trophy, UserCog, Users, Wallet,
  type LucideIcon
} from "lucide-react";

import { can } from "./permissions";
import type { User } from "./types";

export type NavItem = {
  label: string;
  href: string;
  phase: string;
  permission?: string;
};

export type NavSection = "daily" | "team" | "growth" | "system";

export type NavGroup = {
  label: string;
  icon: LucideIcon;
  section: NavSection;
  items: NavItem[];
};

export const navSections: { id: NavSection; label: string; dot: string }[] = [
  { id: "daily", label: "Daily", dot: "#5e5ce6" },
  { id: "team", label: "Team & operations", dot: "#0a84ff" },
  { id: "growth", label: "Growth", dot: "#ff9f0a" },
  { id: "system", label: "System", dot: "#8e8e93" }
];

export const navigation: NavGroup[] = [
  { label: "Dashboard", icon: LayoutDashboard, section: "daily", items: [{ label: "Dashboard", href: "/dashboard", phase: "1", permission: "billing:read" }] },
  { label: "Members", icon: Users, section: "daily", items: [
    { label: "Members", href: "/members", phase: "1" },
    { label: "Birthdays", href: "/members/birthdays", phase: "1" }
  ] },
  { label: "Enquiries", icon: Search, section: "daily", items: [
    { label: "Enquiries", href: "/enquiries", phase: "2", permission: "enquiries:read" },
    { label: "Follow-ups", href: "/enquiries/follow-ups", phase: "2", permission: "enquiries:read" }
  ] },
  { label: "Memberships", icon: CreditCard, section: "daily", items: [{ label: "Plans & subscriptions", href: "/memberships", phase: "1" }] },
  { label: "Billing", icon: Receipt, section: "daily", items: [
    { label: "Payments", href: "/billing", phase: "1" },
    { label: "Dues", href: "/billing/dues", phase: "1" }
  ] },
  { label: "Attendance", icon: CalendarCheck, section: "daily", items: [
    { label: "Check-ins", href: "/attendance", phase: "2", permission: "attendance:read" },
    { label: "Leaderboard", href: "/attendance/leaderboard", phase: "2", permission: "attendance:read" },
    { label: "Staff attendance", href: "/attendance/staff", phase: "2", permission: "attendance:read" }
  ] },
  { label: "Classes", icon: CalendarDays, section: "daily", items: [
    { label: "Batches", href: "/classes", phase: "2", permission: "classes:read" },
    { label: "Calendar", href: "/classes/calendar", phase: "2", permission: "classes:read" },
    { label: "Bookings", href: "/classes/bookings", phase: "2", permission: "classes:read" },
    { label: "Waiting list", href: "/classes/waiting", phase: "2", permission: "classes:read" },
    { label: "Registers", href: "/classes/registers", phase: "2", permission: "classes:read" },
    { label: "Batch attendance", href: "/classes/attendance", phase: "2", permission: "classes:read" },
    { label: "Programs", href: "/programs", phase: "2", permission: "classes:read" },
    { label: "Program attendance", href: "/programs/attendance", phase: "2", permission: "classes:read" },
    { label: "Feedback", href: "/classes/feedback", phase: "2", permission: "feedback:read" },
    { label: "Session feedback", href: "/classes/session-feedback", phase: "2", permission: "feedback:read" }
  ] },
  { label: "Appointments", icon: Clock, section: "daily", items: [{ label: "Appointments", href: "/appointments", phase: "2", permission: "appointments:read" }] },
  { label: "Notifications", icon: Bell, section: "team", items: [
    { label: "Send notification", href: "/notifications", phase: "3", permission: "notifications:read" },
    { label: "WhatsApp", href: "/notifications/whatsapp", phase: "3", permission: "notifications:read" },
    { label: "WhatsApp settings", href: "/notifications/whatsapp/settings", phase: "3", permission: "notifications:read" },
    { label: "Message history", href: "/notifications/whatsapp/history", phase: "3", permission: "notifications:read" }
  ] },
  { label: "Staff", icon: UserCog, section: "team", items: [
    { label: "Staff", href: "/staff", phase: "2", permission: "staff:read" },
    { label: "Access control", href: "/staff/access", phase: "2", permission: "staff:access" },
    { label: "Targets", href: "/staff/targets", phase: "2", permission: "staff:read" },
    { label: "Leave", href: "/staff/leave", phase: "2", permission: "staff:read" }
  ] },
  { label: "Trainer content", icon: Dumbbell, section: "team", items: [
    { label: "Workout plans", href: "/trainer-content/workouts", phase: "3b", permission: "trainer-content:read" },
    { label: "Diet plans", href: "/trainer-content/diets", phase: "3b", permission: "trainer-content:read" },
    { label: "Exercises", href: "/trainer-content/exercises", phase: "3b", permission: "trainer-content:read" },
    { label: "Recipes", href: "/trainer-content/recipes", phase: "3b", permission: "trainer-content:read" },
    { label: "Diet items", href: "/trainer-content/diet-items", phase: "3b", permission: "trainer-content:read" },
    { label: "Measurements", href: "/trainer-content/measurements", phase: "3b", permission: "trainer-content:read" }
  ] },
  { label: "Facility", icon: Building2, section: "team", items: [
    { label: "Equipment", href: "/facility/equipment", phase: "3", permission: "facility:read" },
    { label: "Notices", href: "/facility/notices", phase: "3", permission: "facility:read" },
    { label: "Rules", href: "/facility/rules", phase: "3", permission: "facility:read" },
    { label: "Events", href: "/facility/events", phase: "3", permission: "facility:read" },
    { label: "Feedback", href: "/facility/feedback", phase: "3", permission: "facility:read" }
  ] },
  { label: "Payroll & expenses", icon: Wallet, section: "team", items: [
    { label: "Payroll", href: "/payroll", phase: "3b", permission: "payroll:read" },
    { label: "Expenses", href: "/expenses", phase: "3b", permission: "expenses:read" },
    { label: "Vendors", href: "/expenses/vendors", phase: "3b", permission: "vendors:read" }
  ] },
  { label: "Multi-branch", icon: GitBranch, section: "team", items: [{ label: "Branches", href: "/branches", phase: "3b", permission: "branches:read" }] },
  { label: "App content", icon: Smartphone, section: "growth", items: [
    { label: "Overview", href: "/app-content", phase: "3", permission: "app-content:read" },
    { label: "Gallery", href: "/app-content/gallery", phase: "3", permission: "app-content:read" },
    { label: "Banners", href: "/app-content/banners", phase: "3", permission: "app-content:read" },
    { label: "Action items", href: "/app-content/actions", phase: "3", permission: "app-content:read" },
    { label: "Quick actions", href: "/app-content/quick-actions", phase: "3", permission: "app-content:read" },
    { label: "App permissions", href: "/app-content/permissions", phase: "3", permission: "app-content:read" },
    { label: "Social links", href: "/app-content/social-links", phase: "3", permission: "app-content:read" }
  ] },
  { label: "Community & wallet", icon: Trophy, section: "growth", items: [
    { label: "Community", href: "/community", phase: "3b", permission: "community:read" },
    { label: "Challenges", href: "/community/challenges", phase: "3b", permission: "community:read" },
    { label: "Wallet", href: "/wallet", phase: "3b", permission: "wallet:read" },
    { label: "Transactions", href: "/wallet/transactions", phase: "3b", permission: "wallet:read" }
  ] },
  { label: "Store & e-commerce", icon: ShoppingBag, section: "growth", items: [
    { label: "Store", href: "/store", phase: "3c", permission: "store:read" },
    { label: "Orders", href: "/store/orders", phase: "3c", permission: "store:read" },
    { label: "Course orders", href: "/store/course-orders", phase: "3c", permission: "store:read" }
  ] },
  { label: "Biometrics", icon: Fingerprint, section: "growth", items: [
    { label: "Biometrics", href: "/biometrics", phase: "3c", permission: "biometrics:read" }
  ] },
  { label: "SMS & email", icon: MessageSquare, section: "growth", items: [
    { label: "Messaging", href: "/messaging", phase: "3c", permission: "sms:read" },
    { label: "SMS recharges", href: "/messaging/sms-recharges", phase: "3c", permission: "sms:read" }
  ] },
  { label: "Reports", icon: BarChart3, section: "system", items: [{ label: "Reports", href: "/reports", phase: "3", permission: "reports:read" }] },
  { label: "Settings", icon: Settings, section: "system", items: [
    { label: "Overview", href: "/settings", phase: "3", permission: "settings:read" },
    { label: "Billing settings", href: "/settings/billing", phase: "3", permission: "settings:read" },
    { label: "Branch profile", href: "/settings/branch", phase: "3", permission: "settings:read" },
    { label: "Fitness center", href: "/settings/fitness-center", phase: "3", permission: "settings:read" }
  ] },
  { label: "Help", icon: HelpCircle, section: "system", items: [{ label: "Help", href: "/help", phase: "3" }] }
];

export function visibleNavigation(user: User | null): NavGroup[] {
  return navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || can(user, item.permission))
    }))
    .filter((group) => group.items.length > 0);
}
