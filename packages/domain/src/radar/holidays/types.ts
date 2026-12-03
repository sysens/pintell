/**
 * Public-holiday calendars, as data (one JSON file per country beside this
 * one): what the World Bank's "Business Day" leaves out. Annex I of the
 * Procurement Regulations: "Any day that is an official working day of the
 * Borrower. It excludes the Borrower's official public holidays." Each year
 * cites the acts that fix it; holidays.test.ts checks the files' shape.
 */

/** An act or announcement that fixes a year's days off. */
export interface HolidaySource {
  readonly title: string;
  readonly issuer: string;
  /** The act's number where it has one. */
  readonly number: string | null;
  /** `YYYY-MM-DD`: the day the act was adopted or announced. */
  readonly date: string | null;
  readonly url: string;
  /** `official`: the government's own publication; `news`: a news report of the act. */
  readonly kind: string;
  /** What a reader should know about the source, such as an archived copy or a provisional date. */
  readonly note?: string;
}

/** One day and what makes it so, with the indexes of the year's sources that state it. */
export interface HolidayDate {
  /** `YYYY-MM-DD`. */
  readonly date: string;
  readonly name: string;
  readonly sources: readonly number[];
}

/**
 * A day off certain to come but not dated yet by its act: a religious
 * holiday announced days before it, an annual decree not yet issued. It is
 * not counted; a period it may fall in says so.
 */
export interface HolidayWindow {
  readonly name: string;
  /** `YYYY-MM-DD`, first and last day it may fall on, carried-over days included. */
  readonly from: string;
  readonly to: string;
  /** Why the window is where it is (the expected date, its act). */
  readonly basis: string;
}

export interface HolidayYear {
  readonly year: number;
  /**
   * `YYYY-MM-DD`: the last day the lists cover. 31 December, or earlier for a
   * year whose acts are not issued far enough to trust the rest of it.
   */
  readonly through: string;
  readonly sources: readonly HolidaySource[];
  /** Official days off that fall Monday to Friday, for a five-day working week. */
  readonly daysOff: readonly HolidayDate[];
  /** Saturdays and Sundays declared working days, the other half of a moved day off. */
  readonly workingDays: readonly HolidayDate[];
  /** Days off certain to come in the year but not dated yet. */
  readonly pending?: readonly HolidayWindow[];
}

export interface HolidayCalendar {
  /** The country as the World Bank names the borrower on its notices. */
  readonly country: string;
  /** Other spellings of the country a notice may carry. */
  readonly aliases: readonly string[];
  /** The legal basis, the rules for a holiday on a weekend, and what the sources disagree on. */
  readonly notes: string;
  /** Consecutive years, oldest first. */
  readonly years: readonly HolidayYear[];
}
