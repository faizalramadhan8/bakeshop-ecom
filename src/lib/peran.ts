/**
 * Role yang boleh membuka panel toko online (/shop/admin).
 *
 * `admin` (admin kasir) ikut sejak 26 Des 2026: dia mengelola toko online
 * cabangnya sendiri. Toko mana yang boleh dikelola diputuskan backend
 * (middleware TokoOnlineAktif), bukan daftar ini; daftar ini cuma gerbang
 * tampilan supaya kasir/customer tidak melihat layar panel kosong.
 */
export const ECOM_ADMIN_ROLES = ["ecom_admin", "ecom_superadmin", "superadmin", "admin"];

/** Pemilik/pengelola semua toko online: boleh pindah cabang di panel. */
export function pengelolaSemuaToko(role?: string | null): boolean {
  return role === "superadmin" || role === "ecom_superadmin";
}
