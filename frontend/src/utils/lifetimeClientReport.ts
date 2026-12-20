// Turns a client's whole history into ClientReportPDF props, so the dues
// statement reads like the Client Report.
const day = (d: any) => (d ? new Date(d).toISOString().split("T")[0] : "");
const venueName = (v: any) => (typeof v === "string" ? v : v?.name) || "";

export const buildLifetimeClientReport = (report: any, totals: any) => {
  const clientId = String(report.client?._id || "");
  const bookingRows: any[] = [];
  const rows: any[] = [];

  (report.bookings || []).forEach((booking: any) => {
    const fdl = booking.functionDetailsList?.length
      ? booking.functionDetailsList
      : [{}];
    const services = booking.services || [];
    const total = Number(booking.pricing?.totalAmount) || 0;
    const weights = fdl.map((fd: any) => {
      const match = services.find(
        (s: any) =>
          String(s.service || "").toLowerCase() ===
          String(fd.service || booking.serviceNeeded || "").toLowerCase(),
      );
      return Number(match?.amount ?? match?.rate ?? 0);
    });
    const weightSum = weights.reduce((a: number, b: number) => a + b, 0);

    fdl.forEach((fd: any, i: number) => {
      const base = {
        booking,
        bookingNumber: booking.bookingNumber,
        bookingDate: day(fd.date || booking.createdAt),
        eventName:
          fd.event || fd.eventName || booking.functionDetails?.event || "",
        serviceName: fd.service || booking.serviceNeeded || "",
        serviceNeeded: fd.service || booking.serviceNeeded || "",
        serviceType: fd.serviceType || [],
        venueName: venueName(fd.venue || booking.functionDetails?.venue),
        venueAddress: fd.venue?.address || "",
      };
      // Shares always add up to the booking total.
      const share = weightSum > 0 ? weights[i] / weightSum : 1 / fdl.length;
      bookingRows.push({
        ...base,
        type: "own",
        amountForService: total * share,
      });

      const mine = (list: any[], key: string) =>
        (list || []).filter((x: any) => String(x[key] || "") === clientId);
      const staff = mine(fd.outsourceStaff, "personId");
      const equipment = mine(fd.outsourceEquipment, "rentingFromPersonId");
      const rent = (list: any[]) =>
        list.reduce((s, x) => s + Number(x.rentingAmount || 0), 0);
      if (staff.length || equipment.length) {
        rows.push({
          ...base,
          type: "professional",
          professionalPaidAmount: rent(staff),
          inventoryRentAmount: rent(equipment),
          inventoryName: equipment
            .map((x: any) => x.name || x.modelNo || x.sku)
            .filter(Boolean)
            .join(", "),
        });
      }
    });
  });

  // Rent work done on other clients' bookings.
  (report.rentBookings || []).forEach((booking: any) => {
    (booking.functionDetailsList || []).forEach((fd: any) => {
      const mine = (list: any[], key: string) =>
        (list || []).filter((x: any) => String(x[key] || "") === clientId);
      const staff = mine(fd.outsourceStaff, "personId");
      const equipment = mine(fd.outsourceEquipment, "rentingFromPersonId");
      if (!staff.length && !equipment.length) return;
      const rent = (list: any[]) =>
        list.reduce((s, x) => s + Number(x.rentingAmount || 0), 0);
      rows.push({
        type: "professional",
        bookingNumber: booking.bookingNumber,
        bookingDate: day(fd.date || booking.createdAt),
        serviceName: fd.service || booking.serviceNeeded || "",
        serviceType: fd.serviceType || [],
        professionalPaidAmount: rent(staff),
        inventoryRentAmount: rent(equipment),
        inventoryName: equipment
          .map((x: any) => x.name)
          .filter(Boolean)
          .join(", "),
      });
    });
  });

  // Raw amounts (not allocations) so the closing balance matches net dues.
  const payments = [
    ...(report.payments || []).map((p: any) => ({ ...p, allocations: [] })),
    ...(report.expenses || []).map((e: any) => ({
      ...e,
      isExpense: true,
      method: e.paymentMethod,
      notes: e.purpose,
      receiptNumber: e.transactionId || String(e._id).slice(-6),
    })),
  ];

  const dates = [...bookingRows, ...rows, ...payments]
    .map((r: any) => day(r.bookingDate || r.date))
    .filter(Boolean)
    .sort();

  return {
    client: report.client,
    branch: report.branch,
    bookingRows,
    rows,
    payments,
    startDate: dates[0],
    endDate: dates[dates.length - 1],
    trueTotals: {
      totalAmount: totals.totalBookingAmount,
      totalReceived: totals.totalPaidAmount,
      totalRemaining: totals.totalDuesAmount,
    },
  };
};
