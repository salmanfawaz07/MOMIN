export function prayerReminderDueAt(
  time: string | null | undefined,
  reminderMinutes: number,
  now: number,
  windowMinutes = 2,
) {
  if (!time || !/^([01]\d|2[0-3]):[0-5]\d/.test(time)) return false;
  if (!Number.isInteger(reminderMinutes) || reminderMinutes < 0 || reminderMinutes > 1440) return false;
  const [hour, minute] = time.slice(0, 5).split(':').map(Number);
  const due = hour * 60 + minute - reminderMinutes;
  return due >= 0 && now >= due && now - due <= windowMinutes;
}
