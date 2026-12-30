/**
 * Kunci toko di storefront (26 Des 2026: toko online per cabang).
 *
 * Sejak toko online per cabang, satu toko = satu cabang, dan kuncinya
 * `branch_id`. `location` ("store"/"home") sisa model lama: semua cabang
 * baru juga bernilai "store", jadi mengelompokkan dengan `location` akan
 * mencampur barang dua cabang dalam satu paket. Cadangan ke `location`
 * hanya untuk jawaban backend lama yang belum membawa `branch_id`.
 */
export function kunciToko(x: { branch_id?: string; location?: string } | null | undefined): string {
  return x?.branch_id || x?.location || "store";
}
