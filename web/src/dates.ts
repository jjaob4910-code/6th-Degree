/** 2026-12-14 -> 14/12/26, the date format used everywhere players and the admin see a date. */
export const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;
