"use client";

// Occupant profiles on a lease: people living in the unit who have no login
// (tenants with an account are listed in the Tenants card). Adding or removing
// one changes the lease's occupant count, and with it the extra-occupant
// charge. Editable by owner/landlord on a draft/active lease — mirrors
// occupant.service, which is the real guard.

import { Button, Card, CardContent, CardHeader, CardTitle } from "@repo/ui";
import { useRouter } from "next/navigation";
import { useState } from "react";

import type { LeaseOccupantView } from "@/services/occupant.service";

type Draft = {
  fullName: string;
  phone: string;
  relationship: string;
  dateOfBirth: string;
  idNumber: string;
  note: string;
};

const EMPTY: Draft = {
  fullName: "",
  phone: "",
  relationship: "",
  dateOfBirth: "",
  idNumber: "",
  note: "",
};

function toDraft(o: LeaseOccupantView): Draft {
  return {
    fullName: o.fullName,
    phone: o.phone ?? "",
    relationship: o.relationship ?? "",
    dateOfBirth: o.dateOfBirth ?? "",
    idNumber: o.idNumber ?? "",
    note: o.note ?? "",
  };
}

const field =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const labelCls = "text-xs text-muted-foreground";

function OccupantForm({
  initial,
  submitLabel,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  initial: Draft;
  submitLabel: string;
  pending: boolean;
  error: string | null;
  onSubmit: (draft: Draft) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(initial);
  const set = (key: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDraft((prev) => ({ ...prev, [key]: e.target.value }));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(draft);
      }}
      className="space-y-3 rounded-md border bg-background p-4"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label htmlFor="occ-name" className={labelCls}>
            Full name
          </label>
          <input
            id="occ-name"
            required
            maxLength={120}
            value={draft.fullName}
            onChange={set("fullName")}
            className={field}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="occ-relationship" className={labelCls}>
            Relationship to tenant (optional)
          </label>
          <input
            id="occ-relationship"
            maxLength={60}
            value={draft.relationship}
            onChange={set("relationship")}
            placeholder="Spouse, child, roommate…"
            className={field}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="occ-phone" className={labelCls}>
            Phone (optional)
          </label>
          <input
            id="occ-phone"
            type="tel"
            maxLength={30}
            value={draft.phone}
            onChange={set("phone")}
            className={field}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="occ-dob" className={labelCls}>
            Date of birth (optional)
          </label>
          <input
            id="occ-dob"
            type="date"
            value={draft.dateOfBirth}
            onChange={set("dateOfBirth")}
            className={field}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="occ-id-number" className={labelCls}>
            ID / passport number (optional)
          </label>
          <input
            id="occ-id-number"
            maxLength={40}
            value={draft.idNumber}
            onChange={set("idNumber")}
            className={field}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="occ-note" className={labelCls}>
            Note (optional)
          </label>
          <input
            id="occ-note"
            maxLength={500}
            value={draft.note}
            onChange={set("note")}
            className={field}
          />
        </div>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="flex items-center gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function OccupantsManager({
  leaseId,
  initialOccupants,
  atMaximum,
  showIdDetails,
  canEdit,
}: {
  leaseId: string;
  initialOccupants: LeaseOccupantView[];
  /** The lease is at its occupant cap — adding is blocked until it's raised. */
  atMaximum: boolean;
  showIdDetails: boolean;
  canEdit: boolean;
}) {
  const router = useRouter();
  // "new" = the add form is open; an id = that row is being edited.
  const [open, setOpen] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setOpen(null);
    setError(null);
  }

  async function send(url: string, method: "POST" | "PATCH" | "DELETE", body?: Draft) {
    setError(null);
    setPending(true);
    const res = await fetch(url, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    setPending(false);
    if (!json.success) {
      setError(json.error?.message ?? "Something went wrong");
      return;
    }
    setOpen(null);
    router.refresh();
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="text-lg">Other occupants ({initialOccupants.length})</CardTitle>
        {canEdit && open === null && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={atMaximum}
            onClick={() => setOpen("new")}
          >
            + Add occupant
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          People living here who don&apos;t have a tenant account. Each one counts as an occupant,
          so adding or removing someone changes the extra-occupant charge from the next invoice.
          {canEdit && atMaximum
            ? " This lease is at its maximum — raise it under Occupancy to add someone."
            : ""}
        </p>

        {initialOccupants.length === 0 && open !== "new" ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            No other occupants on this lease.
          </p>
        ) : null}

        {initialOccupants.length > 0 ? (
          <ul className="divide-y text-sm">
            {initialOccupants.map((o) =>
              open === o.id ? (
                <li key={o.id} className="py-3">
                  <OccupantForm
                    initial={toDraft(o)}
                    submitLabel="Save"
                    pending={pending}
                    error={error}
                    onSubmit={(draft) => send(`/api/lease-occupants/${o.id}`, "PATCH", draft)}
                    onCancel={close}
                  />
                </li>
              ) : (
                <li key={o.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="space-y-0.5">
                    <p className="font-medium">
                      {o.fullName}
                      {o.relationship ? (
                        <span className="ml-2 font-normal text-muted-foreground">
                          {o.relationship}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {[
                        o.phone,
                        showIdDetails && o.dateOfBirth ? `Born ${o.dateOfBirth}` : null,
                        showIdDetails && o.idNumber ? `ID ${o.idNumber}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "No details"}
                    </p>
                    {o.note ? <p className="text-xs text-muted-foreground">{o.note}</p> : null}
                  </div>
                  {canEdit && open === null && (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setOpen(o.id)}
                        disabled={pending}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => send(`/api/lease-occupants/${o.id}`, "DELETE")}
                        disabled={pending}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                </li>
              ),
            )}
          </ul>
        ) : null}

        {open === "new" ? (
          <OccupantForm
            initial={EMPTY}
            submitLabel="Add occupant"
            pending={pending}
            error={error}
            onSubmit={(draft) => send(`/api/leases/${leaseId}/occupants`, "POST", draft)}
            onCancel={close}
          />
        ) : null}
        {open === null && error ? <p className="text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}
