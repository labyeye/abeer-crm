export const formatClientAddress = (addr: any) => {
  if (!addr) return "N/A";
  if (typeof addr === "string") return addr;
  const parts = [addr.street, addr.city, addr.state, addr.pincode].filter(
    Boolean,
  );
  return parts.length > 0 ? parts.join(", ") : "N/A";
};

export const buildBookingPdfData = (booking: any) => {
  const functionEntries =
    booking.functionDetailsList && booking.functionDetailsList.length > 0
      ? booking.functionDetailsList
      : booking.functionDetails
        ? [booking.functionDetails]
        : [];

  const services = booking.services || [];
  const items = services.map((s: any) => ({
    description:
      s.description || s.service || booking.serviceNeeded || "Service",
    rate: s.rate ?? 0,
    amount: s.amount ?? (s.rate ?? 0) * (s.quantity ?? 1),
    quantity: s.quantity ?? 1,
  }));

  const schedule = services.map((s: any, idx: number) => {
    const func: any = functionEntries[idx] || {};
    const fallbackFunc: any =
      services.length === 1
        ? functionEntries[0] || booking.functionDetails || {}
        : {};
    const serviceVenue: any =
      s.venue && typeof s.venue === "object" ? s.venue : {};

    return {
      serviceGiven: s.service || booking.serviceNeeded || "-",
      serviceType: Array.isArray(s.serviceType)
        ? s.serviceType.join(", ")
        : s.serviceType || func.type || fallbackFunc.type || "-",
      event: s.event || func.event || fallbackFunc.event || "-",
      date:
        func.date ||
        func.startDate ||
        fallbackFunc.date ||
        fallbackFunc.startDate ||
        "-",
      startTime:
        func.time?.start ||
        fallbackFunc.time?.start ||
        booking.functionDetails?.time?.start ||
        "-",
      endTime:
        func.time?.end ||
        fallbackFunc.time?.end ||
        booking.functionDetails?.time?.end ||
        "-",
      quantity: s.quantity ?? 1,
      price: s.rate ?? 0,
      amount: s.amount ?? (s.rate ?? 0) * (s.quantity ?? 1),
      venue: {
        name:
          func.venue?.name || serviceVenue?.name || fallbackFunc.venue?.name,
        address:
          func.venue?.address ||
          serviceVenue?.address ||
          fallbackFunc.venue?.address,
      },
    };
  });

  const totalAmount =
    booking.pricing?.totalAmount ??
    items.reduce((sum: number, it: any) => sum + (it.amount || 0), 0);

  return {
    bookingNumber: booking.bookingNumber,
    date: booking.createdAt || new Date().toISOString(),
    status: booking.status,
    client: {
      name: booking.client?.name || "N/A",
      address: formatClientAddress(booking.client?.address),
      phone: booking.client?.phone || undefined,
      email: booking.client?.email || undefined,
      contact: booking.client?.phone || booking.client?.email || "N/A",
      gstin: booking.client?.gstNumber || "",
    },
    branch: {
      name: booking.bookingBranch?.name || booking.branch?.name,
      code: booking.bookingBranch?.code || booking.branch?.code,
    },
    company: {
      name: "Abeer Motion Picture Pvt. Ltd.",
      address: "Your Company Address Here",
    },
    items,
    total: totalAmount,
    totalFormatted: `Rs${Number(totalAmount || 0).toLocaleString("en-IN")}`,
    advanceAmount: Number(booking.pricing?.advanceAmount || 0),
    advanceAmountFormatted: `Rs${Number(booking.pricing?.advanceAmount || 0).toLocaleString("en-IN")}`,
    balanceAmount: totalAmount - (booking.pricing?.advanceAmount || 0),
    balanceAmountFormatted: `Rs${Number(totalAmount - (booking.pricing?.advanceAmount || 0)).toLocaleString("en-IN")}`,
    applyGST: booking.pricing?.applyGST || false,
    gstRate: booking.pricing?.gstRate || 0,
    gstAmount: booking.pricing?.gstAmount || 0,
    discountAmount: booking.pricing?.discountAmount || 0,
    event: booking.event,
    notes: booking.notes,
    videoOutput: booking.videoOutput,
    photoOutput: booking.photoOutput,
    rawOutput: booking.rawOutput,
    audioOutput: booking.audioOutput || booking.audio || undefined,
    videoOutputEnabled:
      typeof booking.videoOutputEnabled !== "undefined"
        ? booking.videoOutputEnabled
        : undefined,
    photoOutputEnabled:
      typeof booking.photoOutputEnabled !== "undefined"
        ? booking.photoOutputEnabled
        : undefined,
    rawOutputEnabled:
      typeof booking.rawOutputEnabled !== "undefined"
        ? booking.rawOutputEnabled
        : undefined,
    audioOutputEnabled:
      typeof booking.audioOutputEnabled !== "undefined"
        ? booking.audioOutputEnabled
        : undefined,
    schedule,
    termsAndConditions: [
      "Payment terms as agreed upon booking confirmation.",
      "Cancellation charges apply as per company policy.",
      "All services subject to availability and weather conditions.",
      "Client is responsible for proper permissions and clearances.",
    ],
  };
};
