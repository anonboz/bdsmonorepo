import {
  Bell,
  Building2,
  ClipboardList,
  FileText,
  Gauge,
  HandCoins,
  Home,
  Image,
  Landmark,
  Megaphone,
  Receipt,
  Users,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getSession, type SessionContext } from "@/lib/session";
import { getUnreadCount } from "@/services/notification.service";
import { MobileNav } from "@repo/ui";
import { NotificationBell } from "./_components/notification-bell";

const NAV = [
  { href: "/", label: "Dashboard", icon: Home },
  { href: "/properties", label: "Properties", icon: Building2 },
  { href: "/listings", label: "Listings", icon: Image },
  { href: "/leases", label: "Leases", icon: FileText },
  { href: "/tenants", label: "Tenants", icon: Users },
  { href: "/meter-readings", label: "Meter readings", icon: ClipboardList },
  { href: "/invoices", label: "Generate invoice", icon: Receipt },
  { href: "/payments", label: "Payments", icon: HandCoins },
  { href: "/maintenance", label: "Maintenance", icon: Wrench },
  { href: "/utility-rates", label: "Utility rates", icon: Gauge },
  { href: "/payment-settings", label: "Payment settings", icon: Landmark },
  { href: "/announcements", label: "Announcements", icon: Megaphone },
  { href: "/notifications", label: "Notifications", icon: Bell },
] as const;

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  let session: SessionContext;
  try {
    session = await getSession();
  } catch {
    redirect("/login");
  }
  const unread = await getUnreadCount(session);

  const footer = (
    <>
      <p className="font-medium text-foreground">{session.name}</p>
      <p className="capitalize">{session.role}</p>
    </>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <MobileNav
        items={NAV.map(({ href, label, icon: Icon }) => ({
          href,
          label,
          icon: <Icon className="h-4 w-4 shrink-0" />,
        }))}
        brand={
          <>
            <Building2 className="h-5 w-5 text-primary" />
            Landlord
          </>
        }
        footer={footer}
        actions={<NotificationBell initialUnread={unread} />}
      />

      <aside className="hidden flex-col border-r bg-sidebar text-sidebar-foreground lg:flex">
        <div className="flex h-14 items-center gap-2 px-5 font-semibold">
          <Building2 className="h-5 w-5 text-primary" />
          Landlord
          <NotificationBell initialUnread={unread} className="ml-auto" />
        </div>
        <nav className="flex-1 space-y-1 px-3 py-2">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="border-t px-5 py-3 text-xs text-muted-foreground">{footer}</div>
      </aside>
      <main className="min-w-0">{children}</main>
    </div>
  );
}
