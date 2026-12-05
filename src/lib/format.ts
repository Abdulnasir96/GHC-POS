export const rupiah = (n: number): string => "Rp " + Math.round(n).toLocaleString("id-ID");

export function durasi(since: string | null, now: number): string {
  if (!since) return "";
  const m = Math.max(0, Math.floor((now - new Date(since).getTime()) / 60000));
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}j ${m % 60}m` : `${m}m`;
}
