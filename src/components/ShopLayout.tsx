import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Header } from "./Header";
import { BottomNav } from "./BottomNav";
import { FloatingWA } from "./FloatingWA";
import { AnnouncementBar } from "./AnnouncementBar";
import { decodeToken } from "@/lib/api";
import { cabangDariHost, diDomainUtama, urlKasir, urlMasuk, urlUtama } from "@/lib/alamat";

// Halaman katalog/belanja. Di domain utama (tbksanti.id/shop) halaman-halaman
// ini dialihkan ke landing page untuk memilih cabang (Tahap 3): tiap cabang
// punya toko online di alamatnya sendiri, dan satu pembayaran hanya untuk
// satu toko. Halaman akun & pesanan tetap di domain utama (lintas cabang;
// tautan email dan Finish URL payment gateway menunjuk ke sana).
const HALAMAN_BELANJA = /^\/(|kategori.*|produk\/.*|toko\/.*|keranjang|checkout|cari|wishlist)$/;

// Halaman informasi yang boleh dibaca TANPA login. Ditautkan dari footer
// landing page; kebijakan privasi dan syarat & ketentuan yang hanya bisa
// dibaca setelah membuat akun tidak masuk akal (temuan peninjau 5 Des 2026).
const HALAMAN_PUBLIK = /^\/(tentang|faq|syarat-ketentuan|kebijakan-privasi)$/;

// Layout untuk semua public storefront routes: Header sticky + main + BottomNav.
// Bu Santi 21 Jul 2026: login-first flow — kalau customer buka /shop tanpa
// JWT, redirect ke POS login (`tbksanti.id/`). Storefront jadi private.
export function ShopLayout() {
  const [ok, setOk] = useState<boolean | null>(null);
  const { pathname } = useLocation();
  // Alamat cabang tanpa toko online (cabang offline, mis. Depok). Backend
  // menjawab 404 untuk pengaturan tokonya; tanpa pemeriksaan ini storefront
  // tampil dengan teks bawaan dan katalog kosong, seperti toko yang rusak.
  const [tanpaToko, setTanpaToko] = useState<boolean | null>(cabangDariHost() ? null : false);

  useEffect(() => {
    if (tanpaToko !== null) return;
    fetch("/api/v1/ecom/settings")
      .then(r => setTanpaToko(r.status === 404))
      .catch(() => setTanpaToko(false));
  }, [tanpaToko]);

  useEffect(() => {
    if (tanpaToko !== false) return;
    if (diDomainUtama() && HALAMAN_BELANJA.test(pathname)) {
      window.location.href = urlUtama("/#lokasi");
      return;
    }
    if (HALAMAN_PUBLIK.test(pathname)) { setOk(true); return; }
    const claims = decodeToken();
    if (!claims) {
      // Satu halaman login untuk semua role: tbksanti.id/masuk (2 Des 2026).
      // Dulu "/" — sekarang "/" adalah landing page, dan customer yang belum
      // login akan terpental bolak-balik ke sana tanpa pernah bisa masuk.
      // ?kembali= membawanya pulang ke toko cabang yang tadi dibuka.
      window.location.href = urlMasuk();
      return;
    }
    // Role check: user + superadmin bisa akses storefront.
    // (ecom_admin/superadmin harusnya di /shop/admin, tapi biarkan bisa
    // browse juga kalau mau — read-only test.)
    const role = claims.role || "";
    const allowed = ["user", "superadmin", "ecom_admin", "ecom_superadmin"].includes(role);
    if (!allowed) {
      // Kasir/staff/admin POS accidentally hit /shop → back to POS.
      window.location.href = urlKasir();
      return;
    }
    setOk(true);
  }, [pathname, tanpaToko]);

  if (tanpaToko) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6 text-center">
        <div className="max-w-sm">
          <p className="text-lg font-black text-ink-900">Cabang ini belum punya toko online</p>
          <p className="mt-2 text-sm text-ink-700">
            Silakan datang langsung ke tokonya, atau pilih cabang lain yang sudah melayani belanja online.
          </p>
          <a href={urlUtama("/#lokasi")}
            className="mt-5 inline-flex min-h-[44px] items-center px-5 rounded-xl bg-cherry-600 text-white text-sm font-bold">
            Lihat semua cabang
          </a>
        </div>
      </div>
    );
  }

  if (ok === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-sm text-ink-500">Memuat…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col pb-20 sm:pb-0">
      <AnnouncementBar />
      <Header />
      <main className="flex-1">
        <Outlet />
      </main>
      <BottomNav />
      <FloatingWA />
    </div>
  );
}
