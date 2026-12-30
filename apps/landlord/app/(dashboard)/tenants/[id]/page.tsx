import { format } from "date-fns";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getSession } from "@/lib/session";
import { getOrgTenant } from "@/services/tenant.service";
import { formatMoney } from "@repo/shared";
import { buttonVariants, Card, CardContent, CardHeader, CardTitle } from "@repo/ui";

export const dynamic = "force-dynamic";

const NEUTRAL = "bg-muted text-muted-foreground";

const LEASE_STATUS_STYLES: Record<string, string> = {
  draft: "bg-secondary text-secondary-foreground",
  active: "bg-primary/15 text-primary",
  ended: NEUTRAL,
  terminated: "bg-destructive/15 text-destructive",
  renewed: "bg-accent/15 text-accent-foreground",
};

const INVOICE_STATUS_STYLES: Record<string, string> = {
  draft: "bg-secondary text-secondary-foreground",
  open: "bg-primary/15 text-primary",
  partially_paid: "bg-accent/15 text-accent-foreground",
  paid: NEUTRAL,
  overdue: "bg-destructive/15 text-destructive",
  void: NEUTRAL,
};

const PAYMENT_STATUS_STYLES: Record<string, string> = {
  pending: "bg-accent/15 text-accent-foreground",
  succeeded: "bg-primary/15 text-primary",
  failed: "bg-destructive/15 text-destructive",
  refunded: NEUTRAL,
};

const TICKET_STATUS_STYLES: Record<string, string> = {
  open: "bg-primary/15 text-primary",
  in_progress: "bg-accent/15 text-accent-foreground",
};

function Badge({ value, styles }: { value: string; styles: Record<string, string> }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
        styles[value] ?? NEUTRAL
      }`}
    >
      {value.replaceAll("_", " ")}
    </span>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}

const th = "px-4 py-3 font-medium";
const td = "px-4 py-3";

export default async function TenantDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();

  let tenant: Awaited<ReturnType<typeof getOrgTenant>>;
  try {
    tenant = await getOrgTenant(session, id);
  } catch {
    notFound();
  }

  const activeLeases = tenant.leases.filter((l) => l.status === "active").length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-10">
      <div>
        <Link
          href="/tenants"
          className={buttonVariants({ variant: "ghost", size: "sm" }) + " -ml-2"}
        >
          <ArrowLeft className="size-4" />
          Back to tenants
        </Link>
      </div>

      <header className="space-y-1">
        <h1 className="text-3xl font-semibold">{tenant.name}</h1>
        <p className="text-muted-foreground">
          {activeLeases > 0 ? `${activeLeases} active lease(s)` : "No active lease"} with your
          organization
        </p>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Contact</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Email</dt>
              <dd>
                {tenant.email ? (
                  <a href={`mailto:${tenant.email}`} className="hover:underline">
                    {tenant.email}
                  </a>
                ) : (
                  "—"
                )}
              </dd>
              <dt className="text-muted-foreground">Phone</dt>
              <dd>
                {tenant.phone ? (
                  <a href={`tel:${tenant.phone}`} className="hover:underline">
                    {tenant.phone}
                  </a>
                ) : (
                  "—"
                )}
              </dd>
              <dt className="text-muted-foreground">Account</dt>
              <dd>{tenant.active ? "Active" : "Deactivated"}</dd>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Balance</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p
              className={`text-3xl font-semibold ${tenant.outstanding > 0 ? "text-destructive" : ""}`}
            >
              {formatMoney(tenant.outstanding)}
            </p>
            <p className="text-xs text-muted-foreground">
              Outstanding on the leases this tenant is on, after confirmed payments. Shared with any
              co-tenants on the same lease.
            </p>
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Leases ({tenant.leases.length})</h2>
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-muted-foreground">
                <tr>
                  <th className={th}>Unit</th>
                  <th className={th}>Term</th>
                  <th className={th}>Rent</th>
                  <th className={th}>Living with</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {tenant.leases.map((l) => (
                  <tr key={l.id} className="border-b last:border-0">
                    <td className={td}>
                      <Link href={`/leases/${l.id}`} className="font-medium hover:underline">
                        {l.unit}
                      </Link>
                      <span className="block text-xs text-muted-foreground">
                        {l.isPrimary ? "Primary tenant" : "Co-tenant"} · {l.occupantCount}{" "}
                        occupant(s)
                      </span>
                    </td>
                    <td className={`${td} text-muted-foreground`}>
                      {format(l.startDate, "MMM d, yyyy")} – {format(l.endDate, "MMM d, yyyy")}
                    </td>
                    <td className={td}>
                      {formatMoney(l.rentAmount)}/mo
                      <span className="block text-xs text-muted-foreground">
                        Deposit {formatMoney(l.depositAmount)}
                      </span>
                    </td>
                    <td className={td}>
                      {l.coTenants.length === 0
                        ? "—"
                        : l.coTenants.map((c, i) => (
                            <span key={c.id}>
                              {i > 0 && ", "}
                              <Link href={`/tenants/${c.id}`} className="hover:underline">
                                {c.name}
                              </Link>
                            </span>
                          ))}
                    </td>
                    <td className={td}>
                      <Badge value={l.status} styles={LEASE_STATUS_STYLES} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Bills</h2>
        <Card>
          <CardContent className="overflow-x-auto p-0">
            {tenant.invoices.length === 0 ? (
              <Empty>No bills on this tenant&apos;s leases yet.</Empty>
            ) : (
              <table className="w-full text-sm">
                <thead className="border-b text-left text-muted-foreground">
                  <tr>
                    <th className={th}>Period</th>
                    <th className={th}>Due</th>
                    <th className={`${th} text-right`}>Amount</th>
                    <th className={`${th} text-right`}>Outstanding</th>
                    <th className={th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tenant.invoices.map((inv) => (
                    <tr key={inv.id} className="border-b last:border-0">
                      <td className={td}>
                        <Link href={`/leases/${inv.leaseId}`} className="hover:underline">
                          {format(inv.periodStart, "MMM d")} –{" "}
                          {format(inv.periodEnd, "MMM d, yyyy")}
                        </Link>
                      </td>
                      <td className={`${td} text-muted-foreground`}>
                        {format(inv.dueDate, "MMM d, yyyy")}
                      </td>
                      <td className={`${td} text-right`}>{formatMoney(inv.amount)}</td>
                      <td
                        className={`${td} text-right ${
                          inv.outstanding > 0 ? "font-medium text-destructive" : ""
                        }`}
                      >
                        {formatMoney(inv.outstanding)}
                      </td>
                      <td className={td}>
                        <Badge value={inv.status} styles={INVOICE_STATUS_STYLES} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Payments</h2>
        <Card>
          <CardContent className="overflow-x-auto p-0">
            {tenant.payments.length === 0 ? (
              <Empty>No payments reported on these leases yet.</Empty>
            ) : (
              <table className="w-full text-sm">
                <thead className="border-b text-left text-muted-foreground">
                  <tr>
                    <th className={th}>Reported</th>
                    <th className={th}>For period</th>
                    <th className={th}>Method</th>
                    <th className={`${th} text-right`}>Amount</th>
                    <th className={th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tenant.payments.map((p) => (
                    <tr key={p.id} className="border-b last:border-0">
                      <td className={td}>{format(p.createdAt, "MMM d, yyyy")}</td>
                      <td className={`${td} text-muted-foreground`}>
                        {format(p.periodStart, "MMM d")} – {format(p.periodEnd, "MMM d, yyyy")}
                      </td>
                      <td className={`${td} capitalize`}>{p.method.replaceAll("_", " ")}</td>
                      <td className={`${td} text-right`}>{formatMoney(p.amount)}</td>
                      <td className={td}>
                        <Badge value={p.status} styles={PAYMENT_STATUS_STYLES} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
        <p className="text-xs text-muted-foreground">
          Payments are recorded per bill, not per person, so this lists every payment on the leases
          above.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Maintenance requests</h2>
        <Card>
          <CardContent className="overflow-x-auto p-0">
            {tenant.tickets.length === 0 ? (
              <Empty>This tenant hasn&apos;t raised any requests.</Empty>
            ) : (
              <table className="w-full text-sm">
                <thead className="border-b text-left text-muted-foreground">
                  <tr>
                    <th className={th}>Request</th>
                    <th className={th}>Unit</th>
                    <th className={th}>Raised</th>
                    <th className={th}>Priority</th>
                    <th className={th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tenant.tickets.map((r) => (
                    <tr key={r.id} className="border-b last:border-0">
                      <td className={`${td} font-medium`}>{r.title}</td>
                      <td className={`${td} text-muted-foreground`}>{r.unit}</td>
                      <td className={`${td} text-muted-foreground`}>
                        {format(r.createdAt, "MMM d, yyyy")}
                      </td>
                      <td className={`${td} capitalize`}>{r.priority}</td>
                      <td className={td}>
                        <Badge value={r.status} styles={TICKET_STATUS_STYLES} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
