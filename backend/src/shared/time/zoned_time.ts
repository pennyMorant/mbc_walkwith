const day = 86_400_000;

/** The moment of a day and time of day in a time zone. */
export function zonedInstant(date: string, time: string, timeZone: string) {
  const wall = Date.parse(`${date}T${time}:00Z`);
  // The offset at the first guess may be the one before a clock change.
  const guess = wall - offsetAt(wall, timeZone);
  return new Date(wall - offsetAt(guess, timeZone));
}

/** The day it is in a time zone, such as `2026-12-27`. */
export function dateInZone(moment: Date, timeZone: string) {
  return wallClock(moment.getTime(), timeZone).slice(0, 10);
}

/** When the day it is in a time zone ends. */
export function endOfDayInZone(moment: Date, timeZone: string) {
  return zonedInstant(
    addDays(dateInZone(moment, timeZone), 1),
    "00:00",
    timeZone
  );
}

export function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * day)
    .toISOString()
    .slice(0, 10);
}

/** 0 is Sunday. */
export function weekdayOf(date: string) {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function offsetAt(moment: number, timeZone: string) {
  const whole = Math.floor(moment / 1000) * 1000;
  return Date.parse(`${wallClock(whole, timeZone)}Z`) - whole;
}

function wallClock(moment: number, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    })
      .formatToParts(new Date(moment))
      .map(({ type, value }) => [type, value])
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}
