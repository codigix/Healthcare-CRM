/** The details of a record; {} when they are missing or not valid JSON, so one damaged record does not hide the whole list. */
export function parseDetails(details: unknown): Record<string, any> {
  try {
    const parsed = typeof details === "string" ? JSON.parse(details) : details;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
