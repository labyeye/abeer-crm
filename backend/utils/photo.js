const MAX_PHOTO = 400000; // characters of a data URL, about 300 KB

/** Why a profile photo cannot be saved, or "" when it can. Empty = no photo. */
function photoProblem(value) {
  if (!value) return "";
  if (
    typeof value !== "string" ||
    !/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(value)
  )
    return "Photo must be a JPG, PNG or WebP image";
  return value.length > MAX_PHOTO
    ? "Photo is too large. Choose a smaller one."
    : "";
}

module.exports = { photoProblem };
