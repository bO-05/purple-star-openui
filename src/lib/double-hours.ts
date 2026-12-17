export const DOUBLE_HOURS = [
  { label: "23:00-01:00", hour: 0 }, { label: "01:00-03:00", hour: 2 },
  { label: "03:00-05:00", hour: 4 }, { label: "05:00-07:00", hour: 6 },
  { label: "07:00-09:00", hour: 8 }, { label: "09:00-11:00", hour: 10 },
  { label: "11:00-13:00", hour: 12 }, { label: "13:00-15:00", hour: 14 },
  { label: "15:00-17:00", hour: 16 }, { label: "17:00-19:00", hour: 18 },
  { label: "19:00-21:00", hour: 20 }, { label: "21:00-23:00", hour: 22 },
] as const;

export function doubleHourForClock(clockHour: number): number {
  const hour = ((Math.trunc(clockHour) % 24) + 24) % 24;
  return Math.floor(((hour + 1) % 24) / 2) * 2;
}
