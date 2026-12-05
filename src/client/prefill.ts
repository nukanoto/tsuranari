const PREFIX = "#name=";

export function parsePrefillName(hash: string): string {
  if (!hash.startsWith(PREFIX)) return "";
  try {
    // Match the single-line input and trim whitespace as the API does.
    const name = decodeURIComponent(hash.slice(PREFIX.length))
      .replace(/[\r\n]/g, "")
      .trim();
    return name.length <= 50 ? name : "";
  } catch {
    return "";
  }
}
