import { bookingAPI, branchAPI, clientAPI } from "../../services/api";

const unwrap = (r: any) => r?.data?.data ?? r?.data ?? r;
const nameOf = (b: any) =>
  b && typeof b === "object" ? b.name || b.code || "" : "";
const idOf = (b: any) => (b && typeof b === "object" ? b._id || b.id : b || "");

let branchCache: any[] | null = null;
const branchName = async (ref: any): Promise<string> => {
  if (!ref) return "";
  const direct = nameOf(ref);
  if (direct) return direct;
  try {
    if (!branchCache) {
      const list = unwrap(await branchAPI.getBranches());
      branchCache = Array.isArray(list) ? list : [];
    }
    const hit = branchCache.find((b: any) => String(b._id) === String(ref));
    return hit?.name || hit?.code || "";
  } catch {
    return "";
  }
};

/**
 * Makes sure `payment.branch` is a { name } object for the Payment Voucher.
 * Order: the booking's branch, then the payment's own, then the client's.
 * Works even when the payments API returns bare ids (nothing populated).
 */
export async function withResolvedBranch<T extends Record<string, any>>(
  payment: T,
): Promise<T> {
  try {
    const bookingRefs = [
      ...(payment.allocations || []).map((a: any) => a?.booking),
      payment.booking,
      ...(payment.bookings || []),
    ].filter(Boolean);

    for (const ref of bookingRefs) {
      let ref2: any = ref.bookingBranch || ref.branch;
      if (!ref2) {
        const id = idOf(ref);
        if (!id) continue;
        try {
          const full = unwrap(await bookingAPI.getBooking(String(id)));
          ref2 = full?.bookingBranch || full?.branch;
        } catch {
          ref2 = null;
        }
      }
      const name = await branchName(ref2);
      if (name) return { ...payment, branch: { name } };
    }

    const own = await branchName(payment.branch);
    if (own) return { ...payment, branch: { name: own } };

    const client = payment.client;
    let clientBranch: any =
      client && typeof client === "object" ? client.branch : null;
    if (!clientBranch && client) {
      try {
        clientBranch = unwrap(
          await clientAPI.getClient(String(idOf(client))),
        )?.branch;
      } catch {
        clientBranch = null;
      }
    }
    const cName = await branchName(clientBranch);
    if (cName) return { ...payment, branch: { name: cName } };
  } catch {
    /* branch is optional on the voucher */
  }
  return payment;
}
