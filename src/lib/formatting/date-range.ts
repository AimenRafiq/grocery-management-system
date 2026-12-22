export function getKarachiDateRange(date: string): { start: string; end: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error("Invalid date");
  }
  return {
    start: new Date(`${date}T00:00:00+05:00`).toISOString(),
    end: new Date(`${date}T23:59:59.999+05:00`).toISOString(),
  };
}
