import type { AccountConfig, ScheduleType } from "./types";

export type ScheduleConfig = {
  type: ScheduleType;
  value: string;
};

export type DueCheck = {
  account: AccountConfig;
  latestFinishedAt?: string;
  now: Date;
};

export function getNextRunAt(schedule: ScheduleConfig, after: Date): Date {
  if (schedule.type === "interval") {
    const minutes = /^\d+$/.test(schedule.value) ? Number.parseInt(schedule.value, 10) : Number.NaN;
    if (!Number.isFinite(minutes) || minutes < 1) {
      throw new Error(`Invalid interval schedule value: ${schedule.value}`);
    }
    return new Date(after.getTime() + minutes * 60_000);
  }

  const times = parseFixedTimes(schedule.value);
  const afterMinutes = after.getHours() * 60 + after.getMinutes();

  for (const minutes of times) {
    if (minutes > afterMinutes) {
      return dateAtLocalMinutes(after, minutes);
    }
  }

  const tomorrow = new Date(after);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return dateAtLocalMinutes(tomorrow, times[0]);
}

export function isDueForRun({ account, latestFinishedAt, now }: DueCheck): boolean {
  if (!account.enabled) return false;
  if (!latestFinishedAt) return true;
  const nextRun = getNextRunAt(
    { type: account.scheduleType, value: account.scheduleValue },
    new Date(latestFinishedAt)
  );
  return now.getTime() >= nextRun.getTime();
}

export function parseFixedTimes(value: string): number[] {
  const minutes = value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = /^(\d{2}):(\d{2})$/.exec(part);
      if (!match) throw new Error(`Invalid fixed time: ${part}`);
      const hour = Number.parseInt(match[1], 10);
      const minute = Number.parseInt(match[2], 10);
      if (hour > 23 || minute > 59) throw new Error(`Invalid fixed time: ${part}`);
      return hour * 60 + minute;
    })
    .sort((a, b) => a - b);

  if (minutes.length === 0) throw new Error("At least one fixed time is required");
  return [...new Set(minutes)];
}

function dateAtLocalMinutes(base: Date, minutes: number): Date {
  const result = new Date(base);
  result.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return result;
}
