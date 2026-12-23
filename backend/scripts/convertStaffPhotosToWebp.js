/**
 * Shrinks staff profile photos already in the database to small WebP images.
 * Needs sharp, which the app itself does not use: npm install --no-save sharp
 *   node scripts/convertStaffPhotosToWebp.js                  report only, changes nothing
 *   node scripts/convertStaffPhotosToWebp.js --apply          back up the originals, then convert
 *   node scripts/convertStaffPhotosToWebp.js --restore <file> put the originals back
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const mongoose = require("mongoose");
const sharp = require("sharp");

const MAX_SIZE = 480;
const kb = (n) => `${Math.round(n / 1024)} KB`;

async function main() {
  const apply = process.argv.includes("--apply");
  const restoreAt = process.argv.indexOf("--restore");
  await mongoose.connect(process.env.MONGO_URI);
  console.log(`Database: ${mongoose.connection.host}/${mongoose.connection.name}`);
  const staff = mongoose.connection.collection("staffs");

  if (restoreAt > -1) {
    const originals = JSON.parse(fs.readFileSync(process.argv[restoreAt + 1], "utf8"));
    for (const { _id, avatarUrl } of originals)
      await staff.updateOne({ _id: new mongoose.Types.ObjectId(_id) }, { $set: { avatarUrl } });
    return console.log(`Restored ${originals.length} photos.`);
  }

  const people = await staff
    .find({ avatarUrl: /^data:image\// }, { projection: { avatarUrl: 1 } })
    .toArray();
  const changes = [];
  let before = 0, after = 0, largest = 0, failed = 0;
  for (const { _id, avatarUrl } of people) {
    before += avatarUrl.length;
    largest = Math.max(largest, avatarUrl.length);
    try {
      const webp = await sharp(Buffer.from(avatarUrl.split(",")[1], "base64"))
        .rotate() // keep phone photos upright
        .resize(MAX_SIZE, MAX_SIZE, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
      const next = `data:image/webp;base64,${webp.toString("base64")}`;
      if (next.length < avatarUrl.length) {
        changes.push({ _id, avatarUrl, next });
        after += next.length;
        continue;
      }
    } catch (e) {
      failed++;
      console.warn(`Skipped ${_id}: ${e.message}`);
    }
    after += avatarUrl.length;
  }
  console.log(`${people.length} photos, ${changes.length} to convert, ${failed} unreadable`);
  console.log(`Total ${kb(before)} -> ${kb(after)}, largest now ${kb(largest)}`);
  if (!apply) return console.log("Report only. Run with --apply to convert.");
  if (!changes.length) return;

  const backup = path.join(os.homedir(), `abeer-staff-photos-backup-${Date.now()}.json`);
  fs.writeFileSync(backup, JSON.stringify(changes.map(({ _id, avatarUrl }) => ({ _id, avatarUrl }))), { mode: 0o600 });
  console.log(`Originals saved to ${backup}`);
  let done = 0;
  for (const { _id, avatarUrl, next } of changes) {
    // Matching the old photo skips anyone who changed theirs in the meantime.
    const r = await staff.updateOne({ _id, avatarUrl }, { $set: { avatarUrl: next } });
    done += r.modifiedCount;
  }
  console.log(`Converted ${done} photos.`);
}

main()
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
