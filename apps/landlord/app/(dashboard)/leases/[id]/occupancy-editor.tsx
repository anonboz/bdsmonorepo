"use client";

// Occupancy terms on a lease: how many people the rent covers, the cap, and
// the monthly fee per occupant beyond the included number. The occupant count
// itself is not typed in — it is the tenants plus the occupant profiles (see
// occupants-manager). Read-only unless the caller may edit (owner/landlord, draft/active
// lease — mirrors lease.service › updateLeaseOccupancy).

import { extraOccupantCharge, formatMoney, parseMoneyToCents } from "@repo/shared";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@repo/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type Occupancy = {
  occupantCount: number;
  standardOccupants: number;
  maxOccupants: number | null;
  extraOccupantFee: number; // cents
};

const field =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const labelCls = "text-xs text-muted-foreground";

export function OccupancyEditor({
  leaseId,
  initial,
  tenantCount,
  canEdit,
}: {
  leaseId: string;
  initial: Occupancy;
  tenantCount: number;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [standardOccupants, setStandardOccupants] = useState(String(initial.standardOccupants));
  const [maxOccupants, setMaxOccupants] = useState(
    initial.maxOccupants == null ? "" : String(initial.maxOccupants),
  );
  const [extraOccupantFee, setExtraOccupantFee] = useState(String(initial.extraOccupantFee / 100));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const charge = extraOccupantCharge(initial);

  function cancel() {
    setStandardOccupants(String(initial.standardOccupants));
    setMaxOccupants(initial.maxOccupants == null ? "" : String(initial.maxOccupants));
    setExtraOccupantFee(String(initial.extraOccupantFee / 100));
    setError(null);
    setEditing(false);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    let feeCents: number;
    try {
      feeCents = extraOccupantFee.trim() === "" ? 0 : parseMoneyToCents(extraOccupantFee);
    } catch {
      setError("Enter a valid fee");
      return;
    }
    setPending(true);
    const res = await fetch(`/api/leases/${leaseId}/occupancy`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        standardOccupants: Number(standardOccupants),
        maxOccupants: maxOccupants === "" ? null : Number(maxOccupants),
        extraOccupantFee: feeCents,
      }),
    });
    const json = await res.json();
    setPending(false);
    if (!json.success) {
      setError(json.error?.message ?? "Failed to update occupancy");
      return;
    }
    setEditing(false);
    router.refresh();
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="text-lg">Occupancy</CardTitle>
        {canEdit && !editing && (
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {!editing ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Occupants</dt>
            <dd>
              {initial.occupantCount}
              {initial.maxOccupants != null
                ? ` of ${initial.maxOccupants} maximum`
                : " (no maximum)"}
              <span className="block text-xs text-muted-foreground">
                {tenantCount} tenant(s) + {Math.max(initial.occupantCount - tenantCount, 0)} other
                occupant(s)
              </span>
            </dd>
            <dt className="text-muted-foreground">Included in rent</dt>
            <dd>{initial.standardOccupants}</dd>
            <dt className="text-muted-foreground">Fee per extra occupant</dt>
            <dd>{formatMoney(initial.extraOccupantFee)} / month</dd>
            <dt className="text-muted-foreground">Extra-occupant charge</dt>
            <dd>
              {charge.amount > 0
                ? `${charge.extra} × ${formatMoney(initial.extraOccupantFee)} = ${formatMoney(charge.amount)} / month`
                : "None"}
            </dd>
          </dl>
        ) : (
          <form onSubmit={onSubmit} className="space-y-3">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label htmlFor="occ-included" className={labelCls}>
                  Included in rent
                </label>
                <input
                  id="occ-included"
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={standardOccupants}
                  onChange={(e) => setStandardOccupants(e.target.value)}
                  className={field}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="occ-max" className={labelCls}>
                  Maximum (optional)
                </label>
                <input
                  id="occ-max"
                  type="number"
                  min={initial.occupantCount}
                  step={1}
                  value={maxOccupants}
                  onChange={(e) => setMaxOccupants(e.target.value)}
                  placeholder="No limit"
                  className={field}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="occ-fee" className={labelCls}>
                  Fee per extra occupant
                </label>
                <input
                  id="occ-fee"
                  type="number"
                  min={0}
                  step="any"
                  value={extraOccupantFee}
                  onChange={(e) => setExtraOccupantFee(e.target.value)}
                  className={field}
                />
              </div>
            </div>
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" disabled={pending}>
                {pending ? "Saving…" : "Save"}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={cancel} disabled={pending}>
                Cancel
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Applies from the next invoice; invoices already issued don&apos;t change. Tenants are
              notified.
            </p>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
