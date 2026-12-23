const jwt = require("jsonwebtoken");
const { renderPagePdf } = require("./pdfRenderer");
const { getDocumentDesign, bookingDesignType } = require("./documentDesigns");

/**
 * Renders the booking PDF with the same BookingPDFTemplate React component
 * used for preview/download in booking management, so WhatsApp always sends
 * an identical document.
 * @param {object} booking lean booking with branch, bookingBranch and client populated
 * @returns {Promise<Buffer>}
 */
async function generateBookingPdfBuffer(booking) {
  // The token still matters: the QR code printed on the PDF links to this URL.
  const token = jwt.sign(
    { purpose: "booking_pdf", bookingId: String(booking._id) },
    process.env.JWT_SECRET,
  );
  return renderPagePdf({
    path: `/public/booking-pdf/${booking._id}?token=${token}&renderOnly=1`,
    apiPath: `/bookings/public/${booking._id}/pdf-data`,
    data: {
      ...booking,
      pdfDesign: await getDocumentDesign(bookingDesignType(booking)),
    },
  });
}

/**
 * Stream the booking PDF directly into an Express response.
 */
async function generateBookingPdf(booking, res) {
  const buffer = await generateBookingPdfBuffer(booking);
  const isInvoice = ["completed", "confirmed", "invoice"].includes(
    booking.status,
  );
  const docTitle = isInvoice ? "INVOICE" : "QUOTATION";
  const docNumber = booking.bookingNumber || "";
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${docTitle}-${docNumber}.pdf"`,
  );
  res.send(buffer);
}

module.exports = { generateBookingPdf, generateBookingPdfBuffer };
