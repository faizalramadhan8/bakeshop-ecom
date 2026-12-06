import { Loader2 } from "lucide-react";

/**
 * Tombol "Muat lebih banyak" untuk daftar produk bertahap (Kategori, Cari).
 * Produk berikutnya menyambung di bawah, tanpa pindah halaman — lebih nyaman
 * di HP daripada nomor halaman. Menyebut sisa produk supaya customer tahu
 * masih ada yang belum terlihat.
 */
export function MuatLebihBanyak({ sisa, memuat, onClick }: { sisa: number; memuat: boolean; onClick: () => void }) {
  return (
    <div className="text-center mt-6">
      <button
        type="button"
        onClick={onClick}
        disabled={memuat}
        className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl text-sm font-bold border border-cherry-200 bg-white text-ink-700 hover:border-cherry-400 disabled:opacity-50"
      >
        {memuat && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
        {memuat ? "Memuat…" : sisa > 0 ? `Muat lebih banyak (${sisa} lagi)` : "Muat lebih banyak"}
      </button>
    </div>
  );
}
