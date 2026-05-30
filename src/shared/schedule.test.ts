import { describe, expect, it } from "vitest";
import { getNextRunAt, isDueForRun, parseFixedTimes } from "./schedule";
import type { AccountConfig } from "./types";

const baseAccount: AccountConfig = {
  id: "acc_1",
  platform: "weibo",
  sourceId: "weibo-100",
  handle: "finance_a",
  displayName: "Finance A",
  enabled: true,
  scheduleType: "interval",
  scheduleValue: "30",
  createdAt: "2026-05-29T00:00:00.000Z",
  updatedAt: "2026-05-29T00:00:00.000Z"
};

describe("schedule", () => {
  it("sorts and deduplicates fixed run times", () => {
    expect(parseFixedTimes("18:30, 09:00,18:30, 12:15")).toEqual([540, 735, 1110]);
  });

  it("rejects invalid fixed run times", () => {
    expect(() => parseFixedTimes("09:00,24:00")).toThrow("Invalid fixed time: 24:00");
    expect(() => parseFixedTimes("09:00,noon")).toThrow("Invalid fixed time: noon");
    expect(() => parseFixedTimes(" , ")).toThrow("At least one fixed time is required");
  });

  it("computes the next interval run from the previous run time", () => {
    const next = getNextRunAt(
      { type: "interval", value: "30" },
      new Date("2026-05-29T12:00:00.000Z")
    );

    expect(next.toISOString()).toBe("2026-05-29T12:30:00.000Z");
  });

  it("rejects interval values that are not positive integer strings", () => {
    expect(() => getNextRunAt({ type: "interval", value: "30abc" }, new Date())).toThrow(
      "Invalid interval schedule value: 30abc"
    );
    expect(() => getNextRunAt({ type: "interval", value: "1.5" }, new Date())).toThrow(
      "Invalid interval schedule value: 1.5"
    );
    expect(() => getNextRunAt({ type: "interval", value: "0" }, new Date())).toThrow(
      "Invalid interval schedule value: 0"
    );
  });

  it("computes the next fixed daily run after the previous run time", () => {
    const next = getNextRunAt(
      { type: "fixed_times", value: "09:00,12:00,18:00,23:00" },
      new Date(2026, 4, 29, 12, 1)
    );

    expect(next.getHours()).toBe(18);
    expect(next.getMinutes()).toBe(0);
  });

  it("marks enabled accounts due when now is past the next run", () => {
    expect(
      isDueForRun({
        account: baseAccount,
        latestFinishedAt: "2026-05-29T12:00:00.000Z",
        now: new Date("2026-05-29T12:31:00.000Z")
      })
    ).toBe(true);
  });

  it("marks enabled accounts due when they have no prior run", () => {
    expect(
      isDueForRun({
        account: baseAccount,
        now: new Date("2026-05-29T12:01:00.000Z")
      })
    ).toBe(true);
  });

  it("does not mark enabled accounts due before the next run", () => {
    expect(
      isDueForRun({
        account: baseAccount,
        latestFinishedAt: "2026-05-29T12:00:00.000Z",
        now: new Date("2026-05-29T12:29:59.999Z")
      })
    ).toBe(false);
  });

  it("does not mark disabled accounts due", () => {
    expect(
      isDueForRun({
        account: { ...baseAccount, enabled: false },
        latestFinishedAt: "2026-05-29T12:00:00.000Z",
        now: new Date("2026-05-29T12:31:00.000Z")
      })
    ).toBe(false);
  });
});
