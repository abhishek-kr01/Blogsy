import { scheduleInstants } from "@blogsy/shared";
import { expect, it } from "vitest";

it("validates calendar and IANA timezone, including both occurrences of a repeated hour", () => {
  expect(scheduleInstants("2027-03-14T02:30", "America/New_York")).toEqual([]);
  expect(scheduleInstants("2027-11-07T01:30", "America/New_York")).toEqual([
    "2027-11-07T05:30:00.000Z",
    "2027-11-07T06:30:00.000Z",
  ]);
  expect(scheduleInstants("2027-12-05T11:15", "Asia/Kolkata")).toEqual([
    "2027-12-05T05:45:00.000Z",
  ]);
  expect(scheduleInstants("2027-02-30T11:15", "UTC")).toEqual([]);
  expect(scheduleInstants("2027-05-01T11:15", "+05:30")).toEqual([]);
});
