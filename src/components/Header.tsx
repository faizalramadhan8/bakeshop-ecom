import { Link } from "react-router-dom";
import { Search, ShoppingBag, User } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCart } from "@/lib/cartStore";
import { BakeryLogo } from "./BakeryLogo";
import { usePublicSettings } from "@/lib/publicSettings";

export function Header() {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const { cart } = useCart();
  const cartCount = cart?.total_qty || 0;
  const namaToko = usePublicSettings().store_name?.trim() || "Toko Bahan Kue";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim()) navigate(`/cari?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-cherry-100">
      <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
        {/* Logo + nama toko.
            Namanya ditulis sebagai teks karena logo Bu Santi memuat enam
            baris tulisan di dalamnya — di 36 px semuanya jadi semburat, dan
            tanpa teks pendamping header tidak punya identitas yang terbaca.
            Disembunyikan di layar sempit supaya kolom pencarian tidak
            terdesak; di situ logonya sendiri yang jadi penanda. Dipotong
            12 huruf hanya sampai lg; di layar lebar tampil penuh. */}
        <Link to="/" className="shrink-0 flex items-center gap-2">
          <div className="rounded-xl overflow-hidden shrink-0">
            <BakeryLogo size={36} />
          </div>
          <span className="hidden sm:block text-sm font-black text-ink-900 leading-tight max-w-[12ch] truncate lg:max-w-none lg:whitespace-nowrap">
            {namaToko}
          </span>
        </Link>

        {/* Search */}
        {/* Dibatasi max-w-2xl + mx-auto (6 Des 2026): tanpa batas, di layar
            laptop kolomnya >1000 px dan header terasa "tidak responsif". */}
        <form onSubmit={submit} className="flex-1 relative max-w-2xl mx-auto">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-500 pointer-events-none"
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari bahan kue…"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-cherry-200 bg-cherry-50 text-sm focus:outline-none focus:ring-2 focus:ring-cherry-500/30 focus:border-cherry-400 focus:bg-white"
          />
        </form>

        {/* Actions */}
        <div className="hidden sm:flex items-center gap-1">
          <Link
            to="/keranjang"
            aria-label="Keranjang"
            className="relative w-10 h-10 rounded-xl flex items-center justify-center text-ink-700 hover:bg-cherry-50 hover:text-cherry-500 transition-colors"
          >
            <ShoppingBag size={18} />
            {cartCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-br from-cherry-400 to-cherry-500 text-white text-xs font-black flex items-center justify-center leading-none">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            )}
          </Link>
          <Link
            to="/akun"
            aria-label="Akun"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-ink-700 hover:bg-cherry-50 hover:text-cherry-500 transition-colors"
          >
            <User size={18} />
          </Link>
        </div>
      </div>
    </header>
  );
}
