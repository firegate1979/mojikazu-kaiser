// Daily LINE WORKS report time: 21:00 Asia/Tokyo = 12:00 UTC (same civil date),
// plus 21:10 / 21:20 retries that only run after a failure before any POST.
// Keep in sync with `[triggers] crons` in wrangler.toml.
export const REPORT_HOUR_JST = 21;
export const REPORT_HOUR_UTC = REPORT_HOUR_JST - 9;
export const reportMinutes = [0, 10, 20];
export const REPORT_CRONS = ['0,10,20 ' + REPORT_HOUR_UTC + ' * * *', '0 ' + REPORT_HOUR_UTC + ' * * *'];
