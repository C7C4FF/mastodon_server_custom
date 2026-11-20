export const isValidSchedule = (value: string) =>
  new Date(value).getTime() > Date.now() + 5 * 60_000;

export const toSeoulDateTime = (date: Date) =>
  new Date(date.getTime() + 9 * 60 * 60_000).toISOString().slice(0, 16);
