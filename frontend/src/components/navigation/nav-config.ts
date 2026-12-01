import {
  Activity,
  Bot,
  Boxes,
  Building2,
  CalendarClock,
  CreditCard,
  DollarSign,
  LayoutDashboard,
  Network,
  PlugZap,
  Settings,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItemSpec {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
  section: "primary" | "management" | "administration";
  description: string;
}

export const DASHBOARD_NAV_ITEMS: NavItemSpec[] = [
  // Primary Navigation
  {
    id: "overview",
    label: "Overview",
    href: "/dashboard",
    icon: LayoutDashboard,
    section: "primary",
    description: "Unified cloud intelligence control plane",
  },
  {
    id: "finops",
    label: "FinOps Intelligence",
    href: "/dashboard/finops",
    icon: DollarSign,
    section: "primary",
    description: "Cost attribution, budgets, forecasting & anomalies",
  },
  {
    id: "security",
    label: "Cloud Security",
    href: "/dashboard/security",
    icon: ShieldCheck,
    section: "primary",
    description: "Security posture, risk exposure & blast radius",
  },
  {
    id: "reliability",
    label: "SRE & Reliability",
    href: "/dashboard/reliability",
    icon: Activity,
    section: "primary",
    description: "Service health, metrics, logs & root cause",
  },
  {
    id: "digital-twin",
    label: "Infrastructure Digital Twin",
    href: "/dashboard/digital-twin",
    icon: Network,
    section: "primary",
    description: "2D/3D cloud topology & cross-account mapping",
  },
  {
    id: "investigator",
    label: "AI Investigator",
    href: "/dashboard/investigator",
    icon: Bot,
    section: "primary",
    description: "Evidence-grounded cross-domain AI analysis",
  },

  // Management
  {
    id: "integrations",
    label: "Integrations",
    href: "/dashboard/integrations",
    icon: PlugZap,
    badge: "Setup",
    section: "management",
    description: "AWS IAM read-only delegation & telemetry connectors",
  },
  {
    id: "inventory",
    label: "Resource Inventory",
    href: "/dashboard/inventory",
    icon: Boxes,
    section: "management",
    description: "Discovered compute, network & storage assets",
  },
  {
    id: "events",
    label: "Activity & Events",
    href: "/dashboard/events",
    icon: CalendarClock,
    section: "management",
    description: "Audit logs, telemetry changes & session feed",
  },

  // Administration
  {
    id: "organization",
    label: "Organization",
    href: "/dashboard/organization",
    icon: Building2,
    section: "administration",
    description: "Tenant boundaries, compliance & workspace governance",
  },
  {
    id: "team",
    label: "Team Management",
    href: "/dashboard/team",
    icon: Users,
    section: "administration",
    description: "Member roles, RBAC access & SSO seats",
  },
  {
    id: "billing",
    label: "Billing & Subscription",
    href: "/dashboard/billing",
    icon: CreditCard,
    section: "administration",
    description: "Platform plan, quotas & invoice history",
  },
  {
    id: "settings",
    label: "Settings",
    href: "/dashboard/settings",
    icon: Settings,
    section: "administration",
    description: "Profile, session security & workspace preferences",
  },
];

export const NAV_SECTION_LABELS: Record<NavItemSpec["section"], string> = {
  primary: "Primary Intelligence",
  management: "Management",
  administration: "Administration",
};

export const EXTRA_ROUTE_METADATA: Array<{ prefix: string; spec: NavItemSpec }> = [
  {
    prefix: "/dashboard/billing/transactions",
    spec: {
      id: "billing-transactions",
      label: "Transaction History",
      href: "/dashboard/billing/transactions",
      icon: CreditCard,
      section: "administration",
      description: "Organization-scoped invoices and payment reference history",
    },
  },
  {
    prefix: "/pricing",
    spec: {
      id: "pricing",
      label: "Pricing & Plans",
      href: "/pricing",
      icon: CreditCard,
      section: "administration",
      description: "Backend-configured subscription tiers and resource limits",
    },
  },
  {
    prefix: "/checkout",
    spec: {
      id: "checkout",
      label: "Checkout & Payment",
      href: "/checkout",
      icon: CreditCard,
      section: "administration",
      description: "Server-validated plan activation and payment initiation",
    },
  },
];

export function findNavItemByPath(pathname: string): NavItemSpec {
  const extraMatch = EXTRA_ROUTE_METADATA.find((item) =>
    pathname.startsWith(item.prefix)
  );
  if (extraMatch) return extraMatch.spec;
  const exact = DASHBOARD_NAV_ITEMS.find((item) => item.href === pathname);
  if (exact) return exact;
  const prefixMatch = DASHBOARD_NAV_ITEMS.find(
    (item) => item.href !== "/dashboard" && pathname.startsWith(item.href)
  );
  return prefixMatch ?? DASHBOARD_NAV_ITEMS[0];
}
