// Gives existing clients an ID like LABH20261223A, from their name and the date
// they were added. Clients that already have one are left alone.
// Dry run by default; pass --apply to write.
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
const mongoose = require("mongoose");
const Client = require("../models/Client");
const Counter = require("../models/Counter");
const { nextClientCode, clientCodeBase, suffix } = require("../utils/clientCode");

const APPLY = process.argv.includes("--apply");

(async () => {
  await mongoose.connect(process.env.MONGO_URI, { autoIndex: APPLY });
  const clients = await Client.find({ clientCode: { $exists: false } })
    .select("name createdAt")
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  const seen = new Map();
  for (const c of clients) {
    const added = c.createdAt || c._id.getTimestamp();
    let code;
    if (APPLY) {
      code = await nextClientCode(c.name, added);
      await Client.collection.updateOne(
        { _id: c._id, clientCode: { $exists: false } },
        { $set: { clientCode: code } },
      );
    } else {
      const base = clientCodeBase(c.name, added);
      if (!seen.has(base))
        seen.set(base, (await Counter.findById(`client-${base}`).lean())?.seq || 0);
      seen.set(base, seen.get(base) + 1);
      code = base + suffix(seen.get(base));
    }
    console.log(`${c.name} -> ${code}`);
  }
  console.log(`${clients.length} clients ${APPLY ? "updated" : "would be updated (dry run)"}`);
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
