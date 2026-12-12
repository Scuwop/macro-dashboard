import { daysBetween } from "@/lib/dates";

export type FomcMeeting = {
  start: string;
  end: string;
  sep: boolean;
  note?: string;
};

/**
 * Tentative FOMC calendar published by the Board of Governors.
 * 2026: announced August 9, 2024.
 * 2027: revised November 12, 2026. The October meeting is a strategy
 * session, not a policy decision. A meeting stays tentative until the
 * Committee confirms it at the prior meeting.
 */
export const FOMC_MEETINGS: readonly FomcMeeting[] = [
  { start: "2026-01-27", end: "2026-01-28", sep: false },
  { start: "2026-03-17", end: "2026-03-18", sep: true },
  { start: "2026-04-28", end: "2026-04-29", sep: false },
  { start: "2026-06-16", end: "2026-06-17", sep: true },
  { start: "2026-07-28", end: "2026-07-29", sep: false },
  { start: "2026-09-15", end: "2026-09-16", sep: true },
  { start: "2026-10-27", end: "2026-10-28", sep: false },
  { start: "2026-12-08", end: "2026-12-09", sep: true },
  { start: "2027-01-26", end: "2027-01-27", sep: false },
  { start: "2027-03-16", end: "2027-03-17", sep: true },
  { start: "2027-04-27", end: "2027-04-28", sep: false },
  { start: "2027-06-08", end: "2027-06-09", sep: true },
  { start: "2027-07-27", end: "2027-07-28", sep: false },
  { start: "2027-09-14", end: "2027-09-15", sep: true },
  {
    start: "2027-10-26",
    end: "2027-10-27",
    sep: false,
    note: "Strategy meeting, not a policy decision",
  },
  { start: "2027-11-16", end: "2027-11-17", sep: true },
];

export function nextMeeting(today: string): (FomcMeeting & { days: number }) | null {
  const meeting = FOMC_MEETINGS.find((item) => item.end >= today);
  if (!meeting) return null;
  return { ...meeting, days: daysBetween(today, meeting.end) };
}
