import Link from "next/link";

import { getSession } from "@/lib/session";
import { listOrgTenants } from "@/services/tenant.service";
import { formatMoney } from "@repo/shared";
import { Card, CardContent } from "@repo/ui";

export const dynamic = "force-dynamic";

export default async function TenantsPage() {
  const session = await getSession();
  const rows = await listOrgTenants(session);
  const current = rows.filter((r) => r.activeLeases > 0).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold">Tenants</h1>
        <p className="text-muted-foreground">
          {rows.length} tenant(s) on your leases, {current} with an active lease.
        </p>
      </header>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No tenants yet. They appear here once they are on a lease.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Tenant</th>
                  <th className="px-4 py-3 font-medium">Unit</th>
                  <th className="px-4 py-3 font-medium">Leases</th>
                  <th className="px-4 py-3 text-right font-medium">Outstanding</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link href={`/tenants/${r.id}`} className="font-medium hover:underline">
                        {r.name}
                      </Link>
                      <span className="block text-xs text-muted-foreground">
                        {[r.email, r.phone].filter(Boolean).join(" · ") || "No contact details"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{r.unit ?? "—"}</td>
                    <td className="px-4 py-3">
                      {r.activeLeases > 0 ? (
                        <span className="inline-flex rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
                          {r.activeLeases} active
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                          None active
                        </span>
                      )}
                      {r.totalLeases > r.activeLeases && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          {r.totalLeases} total
                        </span>
                      )}
                    </td>
                    <td
                      className={`px-4 py-3 text-right ${
                        r.outstanding > 0 ? "font-medium text-destructive" : "text-muted-foreground"
                      }`}
                    >
                      {formatMoney(r.outstanding)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
      <p className="text-xs text-muted-foreground">
        Outstanding is the open balance on the leases a tenant is on, so co-tenants on the same
        lease show the same amount.
      </p>
    </div>
  );
}
