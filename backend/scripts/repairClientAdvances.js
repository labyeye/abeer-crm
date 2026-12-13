// Repairs data left by the old payment edit/delete bug:
//  1. client.advanceBalance can only come from payments' advanceCredit, so it is
//     capped at the sum of advanceCredit of the client's existing payments
//     (deleted payments used to leave their advance behind).
//  2. allocations saved by old edits have appliedAmount = advancedAmount = 0;
//     the amount was applied, so store it — delete/edit can then reverse it.
// Dry run by default; pass --apply to write.
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
const mongoose = require("mongoose");
const Client = require("../models/Client");
const Payment = require("../models/Payment");

const APPLY = process.argv.includes("--apply");

(async () => {
  await mongoose.connect(process.env.MONGO_URI);

  const credits = await Payment.aggregate([
    { $group: { _id: "$client", total: { $sum: "$advanceCredit" } } },
  ]);
  const creditBy = new Map(credits.map((c) => [String(c._id), c.total || 0]));
  const clients = await Client.find({ advanceBalance: { $gt: 0 } });
  for (const c of clients) {
    const cap = creditBy.get(String(c._id)) || 0;
    if (c.advanceBalance > cap) {
      console.log(`advance ${c.name}: ${c.advanceBalance} -> ${cap}`);
      if (APPLY) {
        c.advanceBalance = cap;
        await c.save();
      }
    }
  }

  const payments = await Payment.find({
    allocations: {
      $elemMatch: { appliedAmount: 0, advancedAmount: 0, amount: { $gt: 0 } },
    },
  });
  for (const p of payments) {
    for (const a of p.allocations) {
      if (!a.appliedAmount && !a.advancedAmount && a.amount > 0) {
        console.log(`allocation ${p.receiptNumber}: applied 0 -> ${a.amount}`);
        a.appliedAmount = a.amount;
      }
    }
    if (APPLY) await p.save({ validateBeforeSave: false });
  }

  console.log(APPLY ? "Applied." : "Dry run. Re-run with --apply to write.");
  await mongoose.disconnect();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
