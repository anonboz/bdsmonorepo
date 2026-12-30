// THIN route handler: resolve session → gate role on writes → call service → shape
// response. No business logic, no Prisma here.

import { apiSuccess, handleRouteError } from "@/lib/api";
import { getSession, requireRole } from "@/lib/session";
import { addLeaseOccupant, listLeaseOccupants } from "@/services/occupant.service";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/leases/:id/occupants — occupant profiles (ID details: owner/landlord only). */
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const session = await getSession();
    const { id } = await params;
    return apiSuccess(await listLeaseOccupants(session, id));
  } catch (err) {
    return handleRouteError(err, "Failed to list occupants");
  }
}

/** POST /api/leases/:id/occupants — add an occupant profile (owner/landlord). */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const session = await getSession();
    requireRole(session, "owner", "landlord");
    const { id } = await params;
    const body = await req.json();
    return apiSuccess(await addLeaseOccupant(session, id, body), 201);
  } catch (err) {
    return handleRouteError(err, "Failed to add occupant");
  }
}
