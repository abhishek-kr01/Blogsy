// Return all instants for a minute in the selected zone. DST gaps have none.
export function scheduleInstants(local: string, timezone: string): string[] {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return [];
  const wall = Date.parse(local + ":00Z");
  if (
    !Number.isFinite(wall) ||
    new Date(wall).toISOString().slice(0, 16) !== local
  )
    return [];
  let format: Intl.DateTimeFormat;
  try {
    if (/^[+-]/.test(timezone)) return [];
    format = new Intl.DateTimeFormat("sv-SE", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
  } catch {
    return [];
  }
  const localAt = (instant: number) => format.format(instant).replace(" ", "T");
  const matches = new Set<string>();
  for (const hours of [-36, -12, 0, 12, 36]) {
    const sample = wall + hours * 3_600_000;
    const offset = Date.parse(localAt(sample) + ":00Z") - sample;
    const instant = wall - offset;
    if (localAt(instant) === local)
      matches.add(new Date(instant).toISOString());
  }
  return [...matches].sort();
}
