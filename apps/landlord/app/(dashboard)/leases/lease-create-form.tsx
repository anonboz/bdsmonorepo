"use client";

// Collapsible "New lease" form. Picks a unit (rent prefills from the unit),
// the term, deposit, rent due day, and the tenants by account email — the
// first email is the primary tenant. The lease is created as a draft and the
// landlord lands on its page to adjust fees and activate it.

import { extraOccupantCharge, formatMoney, parseMoneyToCents } from "@repo/shared";
import { Button } from "@repo/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";

export type UnitOption = { id: string; label: string; rentAmount: number };

function centsToMajor(cents: number): string {
  return String(cents / 100);
}

function isoFromDate(date: string): string {
  return `${date}T00:00:00.000Z`;
}

const field =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const labelCls = "text-sm font-medium";

export function LeaseCreateForm({ units }: { units: UnitOption[] }) {
  const router = useRouter();
  const first = units[0];
  const [open, setOpen] = useState(false);
  const [unitId, setUnitId] = useState(first?.id ?? "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [rentAmount, setRentAmount] = useState(first ? centsToMajor(first.rentAmount) : "");
  const [depositAmount, setDepositAmount] = useState("");
  const [rentDueDay, setRentDueDay] = useState("1");
  const [emails, setEmails] = useState<string[]>([""]);
  // Occupancy: blank count = one per tenant, blank "included" = the count.
  const [occupantCount, setOccupantCount] = useState("");
  const [standardOccupants, setStandardOccupants] = useState("");
  const [maxOccupants, setMaxOccupants] = useState("");
  const [extraOccupantFee, setExtraOccupantFee] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function onUnitChange(id: string) {
    setUnitId(id);
    const unit = units.find((u) => u.id === id);
    if (unit) setRentAmount(centsToMajor(unit.rentAmount));
  }

  function setEmail(index: number, value: string) {
    setEmails((prev) => prev.map((e, i) => (i === index ? value : e)));
  }

  // Mirrors the server defaults so the preview matches what will be saved.
  const tenantCount = Math.max(emails.filter((v) => v.trim() !== "").length, 1);
  const occupants = occupantCount === "" ? tenantCount : Number(occupantCount);
  const included = standardOccupants === "" ? occupants : Number(standardOccupants);
  const feeMajor = extraOccupantFee.trim() === "" ? 0 : Number.parseFloat(extraOccupantFee);
  const extraPreview = extraOccupantCharge({
    occupantCount: occupants,
    standardOccupants: included,
    extraOccupantFee: Number.isFinite(feeMajor) ? Math.round(feeMajor * 100) : 0,
  });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (endDate <= startDate) {
      setError("The end date must be after the start date");
      return;
    }
    let rentCents: number;
    let depositCents: number;
    let extraFeeCents: number;
    try {
      rentCents = parseMoneyToCents(rentAmount);
      depositCents = depositAmount.trim() === "" ? 0 : parseMoneyToCents(depositAmount);
      extraFeeCents = extraOccupantFee.trim() === "" ? 0 : parseMoneyToCents(extraOccupantFee);
    } catch {
      setError("Enter valid amounts");
      return;
    }
    const tenantEmails = emails.map((v) => v.trim()).filter((v) => v !== "");
    if (maxOccupants !== "" && occupants > Number(maxOccupants)) {
      setError(`This lease allows at most ${maxOccupants} occupants`);
      return;
    }

    setPending(true);
    const res = await fetch("/api/leases", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        unitId,
        startDate: isoFromDate(startDate),
        endDate: isoFromDate(endDate),
        rentAmount: rentCents,
        depositAmount: depositCents,
        rentDueDay: Number(rentDueDay),
        tenantEmails,
        occupantCount: occupants,
        standardOccupants: included,
        maxOccupants: maxOccupants === "" ? null : Number(maxOccupants),
        extraOccupantFee: extraFeeCents,
      }),
    });
    const json = await res.json();
    if (!json.success) {
      setPending(false);
      setError(json.error?.message ?? "Failed to create lease");
      return;
    }
    router.push(`/leases/${json.data.id}`);
    router.refresh();
  }

  if (!open) {
    return (
      <Button type="button" onClick={() => setOpen(true)} disabled={units.length === 0}>
        + New lease
      </Button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-md border bg-background p-4">
      <div className="space-y-1.5">
        <label htmlFor="lease-unit" className={labelCls}>
          Unit
        </label>
        <select
          id="lease-unit"
          value={unitId}
          onChange={(e) => onUnitChange(e.target.value)}
          required
          className={field}
        >
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="lease-start" className={labelCls}>
            Start date
          </label>
          <input
            id="lease-start"
            type="date"
            required
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className={field}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="lease-end" className={labelCls}>
            End date
          </label>
          <input
            id="lease-end"
            type="date"
            required
            min={startDate || undefined}
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className={field}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label htmlFor="lease-rent" className={labelCls}>
            Monthly rent
          </label>
          <input
            id="lease-rent"
            type="number"
            min={0}
            step="any"
            required
            value={rentAmount}
            onChange={(e) => setRentAmount(e.target.value)}
            className={field}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="lease-deposit" className={labelCls}>
            Deposit (optional)
          </label>
          <input
            id="lease-deposit"
            type="number"
            min={0}
            step="any"
            value={depositAmount}
            onChange={(e) => setDepositAmount(e.target.value)}
            className={field}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="lease-due-day" className={labelCls}>
            Rent due day
          </label>
          <input
            id="lease-due-day"
            type="number"
            min={1}
            max={28}
            step={1}
            required
            value={rentDueDay}
            onChange={(e) => setRentDueDay(e.target.value)}
            className={field}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <span className={labelCls}>Tenants</span>
        {emails.map((email, i) => (
          <div key={i} className="flex items-center gap-2">
            <input
              type="email"
              required={i === 0}
              value={email}
              onChange={(e) => setEmail(i, e.target.value)}
              placeholder={i === 0 ? "Primary tenant's email" : "Co-tenant's email"}
              aria-label={i === 0 ? "Primary tenant's email" : `Co-tenant ${i} email`}
              className={field}
            />
            {i > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEmails((prev) => prev.filter((_, idx) => idx !== i))}
              >
                Remove
              </Button>
            )}
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setEmails((prev) => [...prev, ""])}
        >
          + Add co-tenant
        </Button>
        <p className="text-xs text-muted-foreground">
          Use the email each tenant signs in to the tenant app with. The first one is the primary
          tenant.
        </p>
      </div>

      <div className="space-y-1.5">
        <span className={labelCls}>Occupancy</span>
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="space-y-1.5">
            <label htmlFor="lease-occupants" className="text-xs text-muted-foreground">
              Occupants
            </label>
            <input
              id="lease-occupants"
              type="number"
              min={tenantCount}
              step={1}
              value={occupantCount}
              onChange={(e) => setOccupantCount(e.target.value)}
              placeholder={String(tenantCount)}
              className={field}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="lease-included" className="text-xs text-muted-foreground">
              Included in rent
            </label>
            <input
              id="lease-included"
              type="number"
              min={1}
              step={1}
              value={standardOccupants}
              onChange={(e) => setStandardOccupants(e.target.value)}
              placeholder={String(occupants)}
              className={field}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="lease-max" className="text-xs text-muted-foreground">
              Maximum (optional)
            </label>
            <input
              id="lease-max"
              type="number"
              min={1}
              step={1}
              value={maxOccupants}
              onChange={(e) => setMaxOccupants(e.target.value)}
              placeholder="No limit"
              className={field}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="lease-extra-fee" className="text-xs text-muted-foreground">
              Fee per extra occupant
            </label>
            <input
              id="lease-extra-fee"
              type="number"
              min={0}
              step="any"
              value={extraOccupantFee}
              onChange={(e) => setExtraOccupantFee(e.target.value)}
              placeholder="0"
              className={field}
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Rent covers the included occupants; each one beyond that pays the extra fee every month.
          {extraPreview.amount > 0
            ? ` Now: ${extraPreview.extra} extra × ${formatMoney(extraPreview.amount / extraPreview.extra)} = ${formatMoney(extraPreview.amount)} / month.`
            : " Now: no extra-occupant charge."}
        </p>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending || unitId === ""}>
          {pending ? "Creating…" : "Create draft lease"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          Cancel
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Created as a draft with the property&apos;s default fees. Tenants are notified now; mark it
        active on the lease page once it&apos;s signed.
      </p>
    </form>
  );
}
