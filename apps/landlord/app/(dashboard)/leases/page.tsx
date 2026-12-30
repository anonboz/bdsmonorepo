import { format } from "date-fns";
import Link from "next/link";

import { getSession } from "@/lib/session";
import { listLeases } from "@/services/lease.service";
import { listLeasableUnits } from "@/services/property.service";
import { formatMoney } from "@repo/shared";
import { Card, CardContent } from "@repo/ui";

import { LeaseCreateForm, type UnitOption } from "./lease-create-form";

export const dynamic = "force-dynamic";

const STATUS_STYLES: Record<string, string> = {
  draft: "bg-secondary text-secondary-foreground",
  active: "bg-primary/15 text-primary",
  ended: "bg-muted text-muted-foreground",
  terminated: "bg-destructive/15 text-destructive",
  renewed: "bg-accent/15 text-accent-foreground",
};

export default async function LeasesPage() {
  const session = await getSession();
  const [{ rows, total }, units] = await Promise.all([
    listLeases(session, {}),
    listLeasableUnits(session),
  ]);
  const unitOptions: UnitOption[] = units.map((u) => ({
    id: u.id,
    label: `${u.property.name} · ${u.label}`,
    rentAmount: u.rentAmount,
  }));

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold">Leases</h1>
        <p className="text-muted-foreground">{total} lease(s) in this organization.</p>
      </header>

      <LeaseCreateForm units={unitOptions} />
      {unitOptions.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Add a unit to a property before creating a lease.
        </p>
      )}

      {rows.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            No leases yet. Create one with “New lease” to get started.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Unit</th>
                  <th className="px-4 py-3 font-medium">Term</th>
                  <th className="px-4 py-3 font-medium">Rent</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((lease) => (
                  <tr key={lease.id} className="border-b last:border-0">
                    <td className="px-4 py-3">
                      <Link href={`/leases/${lease.id}`} className="hover:underline">
                        <span className="font-medium">{lease.unit.property.name}</span>
                        <span className="text-muted-foreground"> · {lease.unit.label}</span>
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {format(lease.startDate, "MMM d, yyyy")} –{" "}
                      {format(lease.endDate, "MMM d, yyyy")}
                    </td>
                    <td className="px-4 py-3">{formatMoney(lease.rentAmount)}/mo</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
                          STATUS_STYLES[lease.status] ?? "bg-muted text-muted-foreground"
                        }`}
                      >
                        {lease.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
