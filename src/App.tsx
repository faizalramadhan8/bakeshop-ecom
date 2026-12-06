import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { trackPageView } from "@/lib/analytics";
import { ShopLayout } from "@/components/ShopLayout";
import { Home } from "@/pages/Home";
import { Kategori } from "@/pages/Kategori";
import { Produk } from "@/pages/Produk";
import { Toko } from "@/pages/Toko";
import { Keranjang } from "@/pages/Keranjang";
import { Akun } from "@/pages/Akun";
import { Alamat } from "@/pages/Alamat";
import { Checkout } from "@/pages/Checkout";
import { Pesanan } from "@/pages/Pesanan";
import { PesananDetail } from "@/pages/PesananDetail";
import { LacakPaket } from "@/pages/LacakPaket";
import { AdminLogin } from "@/pages/AdminLogin";
import { AdminDashboard } from "@/pages/AdminDashboard";
import { AdminProdukList } from "@/pages/AdminProdukList";
import { AdminProdukEdit } from "@/pages/AdminProdukEdit";
import { AdminProdukBaru } from "@/pages/AdminProdukBaru";
import { AdminPergerakanStok } from "@/pages/AdminPergerakanStok";
import { AdminKategori } from "@/pages/AdminKategori";
import { AdminPesananList } from "@/pages/AdminPesananList";
import { AdminPesananDetail } from "@/pages/AdminPesananDetail";
import { AdminVoucher } from "@/pages/AdminVoucher";
import { AdminKomplain } from "@/pages/AdminKomplain";
import { AdminReview } from "@/pages/AdminReview";
import { AdminCustomers } from "@/pages/AdminCustomers";
import { AdminPesananPrint } from "@/pages/AdminPesananPrint";
import { AdminEcomSettings } from "@/pages/AdminEcomSettings";
import { AdminBroadcasts } from "@/pages/AdminBroadcasts";
import { AdminAnalytics } from "@/pages/AdminAnalytics";
import { AdminActivityLog } from "@/pages/AdminActivityLog";
import { Profil } from "@/pages/Profil";
import { LupaPassword } from "@/pages/LupaPassword";
import { Wishlist } from "@/pages/Wishlist";
import { Cari } from "@/pages/Cari";
import { TentangKami, FAQ, SyaratKetentuan, KebijakanPrivasi } from "@/pages/StaticPages";

// AnalyticsListener — fire GA4 page_view + Meta PageView pada SPA route change.
// Ini terpisah dari App biar useLocation ada di dalam <BrowserRouter>.
function AnalyticsListener() {
  const loc = useLocation();
  useEffect(() => {
    trackPageView(loc.pathname + loc.search);
  }, [loc.pathname, loc.search]);
  return null;
}

export default function App() {
  return (
    <>
    <AnalyticsListener />
    <Routes>
      {/* Public storefront routes wrapped in shared Layout */}
      <Route element={<ShopLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/kategori" element={<Kategori />} />
        <Route path="/kategori/:slug" element={<Kategori />} />
        <Route path="/produk/:id" element={<Produk />} />
        {/* Halaman satu toko — semua barang yang dia jual + alamat jemputnya.
            Dibuka dari baris "Dikirim dari …" di halaman produk. */}
        <Route path="/toko/:location" element={<Toko />} />
        <Route path="/keranjang" element={<Keranjang />} />
        <Route path="/akun" element={<Akun />} />
        <Route path="/akun/alamat" element={<Alamat />} />
        <Route path="/akun/profil" element={<Profil />} />
        <Route path="/wishlist" element={<Wishlist />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/pesanan" element={<Pesanan />} />
        <Route path="/pesanan/:id" element={<PesananDetail />} />
        {/* Lacak paket di dalam aplikasi — menggantikan lemparan keluar ke
            track.biteship.com. React Router v6 memeringkat rute per
            kekhususan, jadi urutannya tidak berpengaruh di sini. */}
        <Route path="/pesanan/:id/lacak" element={<LacakPaket />} />
        <Route path="/cari" element={<Cari />} />
        {/* Sprint 3 #11 — legal & info pages */}
        <Route path="/tentang" element={<TentangKami />} />
        <Route path="/faq" element={<FAQ />} />
        <Route path="/syarat-ketentuan" element={<SyaratKetentuan />} />
        <Route path="/kebijakan-privasi" element={<KebijakanPrivasi />} />
      </Route>

      {/* Public standalone (no ShopLayout — user belum login) */}
      <Route path="/lupa-password" element={<LupaPassword />} />

      {/* Admin routes (no Layout) */}
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/admin" element={<AdminDashboard />} />
      <Route path="/admin/produk" element={<AdminProdukList />} />
      {/* URUTAN: "baru" harus SEBELUM ":id", kalau tidak kata "baru"
          ke-match sebagai id produk dan halaman tambah tidak pernah terbuka.
          Pola yang sama seperti /admin/pesanan/print. */}
      {/* Produk baru dari panel = produk KHUSUS ONLINE (tidak tampil di
          kasir). Produk kasir dibuat di kasir → Stok. */}
      <Route path="/admin/produk/baru" element={<AdminProdukBaru />} />
      <Route path="/admin/produk/:id" element={<AdminProdukEdit />} />
      <Route path="/admin/pergerakan-stok" element={<AdminPergerakanStok />} />
      <Route path="/admin/kategori" element={<AdminKategori />} />
      <Route path="/admin/pesanan" element={<AdminPesananList />} />
      {/* Print route HARUS sebelum :id supaya "print" tidak ke-match sebagai order ID */}
      <Route path="/admin/pesanan/print" element={<AdminPesananPrint />} />
      <Route path="/admin/pesanan/:id" element={<AdminPesananDetail />} />
      <Route path="/admin/voucher" element={<AdminVoucher />} />
      <Route path="/admin/komplain" element={<AdminKomplain />} />
      <Route path="/admin/ulasan" element={<AdminReview />} />
      <Route path="/admin/customers" element={<AdminCustomers />} />
      <Route path="/admin/pengaturan" element={<AdminEcomSettings />} />
      <Route path="/admin/broadcast" element={<AdminBroadcasts />} />
      <Route path="/admin/laporan" element={<AdminAnalytics />} />
      <Route path="/admin/aktivitas" element={<AdminActivityLog />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
