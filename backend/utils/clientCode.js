const Counter = require("../models/Counter");

// 1 -> A, 2 -> B ... 26 -> Z, 27 -> AA
const suffix = (n) => {
  let s = "";
  for (; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

// First 4 letters of the name + the Indian date the client was added.
const clientCodeBase = (name, date) => {
  const letters = String(name || "")
    .normalize("NFD")
    .replace(/[^a-z]/gi, "")
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, "X");
  const day = new Date(date || Date.now())
    .toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
    .replace(/-/g, "");
  return letters + day;
};

// "Labh Bothra" added on 23 Dec 2026 -> LABH20261223A, the next one -> ...B
const nextClientCode = async (name, date) => {
  const base = clientCodeBase(name, date);
  const bump = () =>
    Counter.findOneAndUpdate(
      { _id: `client-${base}` },
      { $inc: { seq: 1 } },
      { new: true, upsert: true },
    );
  // Two simultaneous first uses can both try to insert the counter.
  const counter = await bump().catch((err) => {
    if (err.code === 11000) return bump();
    throw err;
  });
  return base + suffix(counter.seq);
};

module.exports = { nextClientCode, clientCodeBase, suffix };
