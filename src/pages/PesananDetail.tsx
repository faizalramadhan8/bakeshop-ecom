import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft, Package, MapPin, Truck, CreditCard, Check, Clock, AlertCircle, Copy,
  PackageCheck, Star, X, Sparkles, Wallet, Receipt, Upload, Store, Navigation, Phone,
  type LucideIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import { ordersApi, accountApi, complaintApi, adminApi, formatRp, formatETD, type ComplaintReason, type CustomerOrderDetail, type OrderTrackingEvent } from "@/lib/api";

// ─── Transfer manual ─────────────────────────────────────────────────────────
// Bu Santi memakai transfer manual (payment gateway dimatikan di Pengaturan).
// Sampai 12 Okt 2026 blok ini cuma menulis "Transfer ke rekening toko Bu Santi"
// tanpa pernah menyebut rekeningnya, plus nomor WA contoh yang belum diganti —
// customer harfiah tidak punya cara membayar.
//
// Sekarang: rekening diambil dari Pengaturan POS (satu sumber, dipakai juga
// oleh struk WA), nomor admin dari Pengaturan ecom, dan bukti transfer
// di-upload langsung supaya menempel di pesanan alih-alih tenggelam di chat.
function TransferManual({
  order, onUploaded, onCancel, cancelling,
}: {
  order: CustomerOrderDetail;
  onUploaded: (o: CustomerOrderDetail) => void;
  onCancel: () => void;
  cancelling: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  const [tersalin, setTersalin] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Foto yang DIPILIH tapi belum dikirim. Memisahkan "memilih" dari
  // "mengirim" penting: sebelumnya foto langsung terbang begitu dipilih,
  // jadi salah pilih berarti bukti yang salah sudah masuk ke admin, dan
  // customer tidak pernah sempat memeriksa yang mana yang dia kirim.
  const [calon, setCalon] = useState<{ file: File; preview: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Lepas object URL supaya memori tidak menumpuk saat ganti foto berkali-kali.
  useEffect(() => () => { if (calon) URL.revokeObjectURL(calon.preview); }, [calon]);
  // Rekening + WA milik TOKO pesanan ini, dikirim bersama pesanannya
  // (Tahap 3). SENGAJA tanpa cadangan ke pengaturan umum: di domain utama
  // pengaturan itu milik toko rumah, jadi pesanan Bekasi akan menyuruh
  // transfer ke rekening rumah. Daftar kosong = "hubungi admin".
  const accounts = order.rekening_tujuan ?? [];
  const waNumber = (order.kontak_wa ?? "").trim() || undefined;

  // Keranjang dua toko = dua pesanan, SATU transfer. Nominal yang harus
  // dikirim adalah jumlah keduanya; menampilkan total satu pesanan saja
  // membuat customer mentransfer kurang, lalu pesanannya tertahan.
  const grup = order.group_orders ?? [];
  const nominalTransfer = grup.length > 1 ? (order.group_total ?? order.total) : order.total;

  // Tombolnya ikon saja, jadi keberhasilannya harus kelihatan di tombol itu
  // sendiri — ikon berganti centang sebentar, bukan cuma toast yang gampang
  // kelewat saat mata customer sudah pindah ke aplikasi m-banking.
  const salinTimer = useRef<number | null>(null);
  useEffect(() => () => { if (salinTimer.current) window.clearTimeout(salinTimer.current); }, []);

  const salin = async (nomor: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(nomor.replace(/\s|-/g, ""));
      setTersalin(idx);
      if (salinTimer.current) window.clearTimeout(salinTimer.current);
      salinTimer.current = window.setTimeout(() => setTersalin(null), 2000);
      toast.success("Nomor rekening disalin");
    } catch {
      toast.error("Gagal menyalin. Silakan catat manual.");
    }
  };

  const pilihBerkas = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // boleh pilih berkas sama lagi setelah gagal
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)) {
      setError("Berkas harus berupa foto (JPG, PNG, atau WEBP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Ukuran foto maksimal 5 MB. Coba foto ulang dengan kualitas lebih rendah.");
      return;
    }
    setError(null);
    if (calon) URL.revokeObjectURL(calon.preview);
    setCalon({ file, preview: URL.createObjectURL(file) });
  };

  const kirim = async () => {
    if (!calon) return;
    setError(null);
    setUploading(true);
    try {
      const { url } = await adminApi.uploadImage(calon.file, "payment-proof");
      const updated = await ordersApi.submitPaymentProof(order.id, url);
      URL.revokeObjectURL(calon.preview);
      setCalon(null);
      onUploaded(updated);
      toast.success("Bukti transfer terkirim. Menunggu dicek admin.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim bukti transfer.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mt-3 space-y-4">
      {accounts.length > 0 ? (
        <div>
          <p className="text-sm font-bold text-ink-900 mb-2">
            Transfer {formatRp(nominalTransfer)} ke salah satu rekening berikut
          </p>
          {grup.length > 1 && (
            <div className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
              <p className="text-xs text-amber-900 leading-relaxed">
                Pesanan ini dibuat bersama {grup.length - 1} pesanan lain dari toko berbeda.
                <b> Cukup satu kali transfer</b> sebesar {formatRp(nominalTransfer)} untuk semuanya.
              </p>
              <ul className="mt-1.5 space-y-0.5">
                {grup.map((g) => (
                  <li key={g.order_id} className="text-xs text-amber-900 flex justify-between gap-2">
                    <span className="truncate">
                      {g.store_name}
                      {g.is_self && <span className="text-amber-700"> (pesanan ini)</span>}
                    </span>
                    <span className="tabular-nums shrink-0">{formatRp(g.total)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ul className="space-y-2">
            {accounts.map((a, i) => (
              <li key={i} className="rounded-xl border border-cherry-200 bg-white p-3">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-500">{a.bank_name}</p>
                <div className="flex items-center justify-between gap-3 mt-1">
                  <p className="text-lg font-black text-ink-900 tabular-nums break-all">{a.account_number}</p>
                  <button
                    type="button"
                    onClick={() => salin(a.account_number, i)}
                    aria-label={`Salin nomor rekening ${a.bank_name}`}
                    title="Salin nomor rekening"
                    className={`shrink-0 grid place-items-center h-11 w-11 rounded-xl border active:scale-95 transition-colors ${
                      tersalin === i
                        ? "border-green-300 bg-green-50 text-green-700"
                        : "border-cherry-300 text-cherry-700"
                    }`}
                  >
                    {tersalin === i
                      ? <Check size={18} aria-hidden="true" />
                      : <Copy size={18} aria-hidden="true" />}
                  </button>
                </div>
                <p className="text-sm text-ink-700 mt-0.5">a.n. {a.account_holder}</p>
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink-500 mt-2 leading-relaxed">
            Transfer sesuai jumlah di atas, lalu kirim foto buktinya di bawah ini.
          </p>
        </div>
      ) : (
        <p className="text-sm text-ink-700 leading-relaxed" role="status">
          Rekening tujuan belum tersedia. Silakan hubungi admin lebih dulu sebelum transfer.
        </p>
      )}

      {/* Tiga keadaan yang berbeda jelas, bukan satu tombol serba guna:
          belum pilih → sudah pilih tapi belum kirim → sudah terkirim.
          Memisahkan "memilih" dari "mengirim" membuat customer sempat
          memeriksa foto mana yang dia kirim; sebelumnya foto langsung terbang
          begitu dipilih dan salah pilih berarti bukti salah sudah sampai. */}
      {/* Posisi customer dalam alurnya. Pertanyaan "sekarang gimana?" muncul
          justru setelah mengunggah — tanpa penanda ini layar terlihat sama
          saja sebelum dan sesudah, selain tulisan kecil. */}
      <ol className="flex items-center gap-1 text-[11px] font-bold" aria-label="Status pembayaran">
        {([
          { t: "Transfer", aktif: true },
          { t: "Kirim bukti", aktif: !!order.payment_proof },
          { t: "Dikonfirmasi", aktif: false },
        ]).map((l, i, arr) => (
          <li key={l.t} className="flex items-center gap-1 min-w-0">
            <span
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-full ${
                l.aktif ? "bg-green-100 text-green-800" : "bg-ink-100 text-ink-500"
              }`}
            >
              {l.aktif && <Check size={11} aria-hidden="true" />}
              {l.t}
            </span>
            {i < arr.length - 1 && <span className="text-ink-300" aria-hidden="true">›</span>}
          </li>
        ))}
      </ol>

      {order.payment_proof ? (
        <div className="rounded-xl border border-green-300 bg-green-50 p-3">
          <p className="text-sm font-bold text-green-800 flex items-center gap-1.5">
            <Check size={16} aria-hidden="true" /> Bukti transfer sudah terkirim
          </p>
          <p className="text-xs text-green-700 mt-0.5 leading-relaxed">
            Sekarang menunggu admin mencocokkan dengan mutasi rekening. Kamu akan
            dikabari lewat email begitu pembayaran dikonfirmasi — tidak perlu
            melakukan apa-apa lagi.
          </p>
          {/* Bisa dibuka penuh: foto kecil sering tidak terbaca, dan customer
              berhak memastikan yang terkirim memang bukti yang benar. */}
          <a
            href={order.payment_proof}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 block w-full max-w-[220px] rounded-lg border border-green-200 overflow-hidden"
            aria-label="Buka bukti transfer ukuran penuh"
          >
            <img
              src={order.payment_proof}
              alt="Bukti transfer yang kamu kirim"
              loading="lazy"
              className="w-full"
            />
          </a>
          <p className="text-[11px] text-green-700 mt-1">Ketuk gambar untuk memperbesar.</p>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="mt-2 w-full min-h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-green-300 bg-white text-sm font-bold text-green-800 active:scale-[0.98] transition-transform disabled:opacity-40"
          >
            <Upload size={15} aria-hidden="true" /> Ganti Foto
          </button>
        </div>
      ) : calon ? (
        <div className="rounded-xl border border-cherry-200 bg-white p-3">
          <p className="text-sm font-bold text-ink-900 mb-2">Periksa dulu fotonya</p>
          <img
            src={calon.preview}
            alt="Pratinjau bukti transfer yang akan dikirim"
            className="w-full max-w-[220px] rounded-lg border border-cherry-100"
          />
          <p className="text-xs text-ink-500 mt-1.5 leading-snug">
            Pastikan nominal <b className="text-ink-900">{formatRp(nominalTransfer)}</b> dan
            tanggalnya terbaca jelas.
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="min-h-12 px-4 rounded-xl border border-cherry-200 text-sm font-bold text-ink-700 active:scale-[0.98] transition-transform disabled:opacity-40"
            >
              Ganti Foto
            </button>
            <button
              type="button"
              onClick={kirim}
              disabled={uploading}
              className="flex-1 min-h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-cherry-600 text-white text-sm font-bold active:scale-[0.98] transition-transform disabled:opacity-60"
            >
              {uploading ? (
                <><Clock size={16} className="animate-spin" aria-hidden="true" /> Mengirim…</>
              ) : (
                <><Check size={16} aria-hidden="true" /> Kirim Sekarang</>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-cherry-600 text-white text-sm font-bold active:scale-[0.98] transition-transform"
          >
            <Upload size={16} aria-hidden="true" /> Pilih Foto Bukti Transfer
          </button>
          <p className="text-xs text-ink-500 mt-1.5 text-center">
            Bisa pilih dari galeri atau foto langsung. Maksimal 5 MB.
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-semibold text-cherry-700 bg-cherry-50 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {/* TANPA atribut `capture`. Dengan `capture="environment"` ponsel
          langsung membuka kamera dan galeri tidak bisa dipilih — padahal bukti
          transfer biasanya sudah berupa tangkapan layar mobile banking yang
          tersimpan di galeri, bukan sesuatu yang difoto saat itu juga.
          `accept="image/*"` saja membuat sistem menawarkan dua-duanya. */}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        onChange={pilihBerkas}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />

      <div className="flex items-center gap-3 flex-wrap">
        {waNumber && (
          <a
            href={`https://wa.me/${waNumber.replace(/\D/g, "").replace(/^0/, "62")}?text=${encodeURIComponent(`Halo, saya mau tanya pesanan #${order.id.slice(0, 8)}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-bold text-ink-700 underline"
          >
            Hubungi admin
          </a>
        )}
        <button
          type="button"
          onClick={onCancel}
          disabled={cancelling}
          className="text-xs font-bold text-ink-500 hover:text-cherry-600 disabled:opacity-40"
        >
          Batalkan pesanan
        </button>
      </div>
    </div>
  );
}

// Map courier name (case-insensitive substring) → tracking URL template.
// Return null kalau kurir tidak dikenal — FE hide tombol lacak.
// PeristiwaTerakhir — satu baris status terbaru dari kurir.
//
// Sengaja satu baris: yang dicari orang di halaman pesanan adalah jawaban
// cepat, bukan riwayat lengkap. Riwayatnya ada di halaman Lacak Paket.
//
// Gagal memuat TIDAK menampilkan apa pun — ini informasi tambahan, dan pesan
// kesalahan di sini cuma menakuti orang tentang pesanan yang sebenarnya
// baik-baik saja.
function PeristiwaTerakhir({ orderId }: { orderId: string }) {
  const [item, setItem] = useState<OrderTrackingEvent | null>(null);

  useEffect(() => {
    let batal = false;
    ordersApi
      .getTracking(orderId)
      .then((d) => {
        if (batal || !d || d.history.length === 0) return;
        setItem(d.history[d.history.length - 1]);
      })
      .catch(() => {});
    return () => {
      batal = true;
    };
  }, [orderId]);

  if (!item) return null;
  return (
    <div className="flex items-start gap-2 mt-2 p-3 rounded-xl bg-cherry-50 border border-cherry-100">
      <Truck size={14} className="text-cherry-500 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-sm font-bold text-ink-900 leading-snug">{item.label}</p>
        <p className="text-xs text-ink-500 mt-0.5">{formatTimeRelative(item.updated_at)}</p>
      </div>
    </div>
  );
}

// formatTimeRelative — "2 jam lalu" lebih cepat dicerna daripada tanggal
// lengkap saat yang ditanya adalah "barusan atau kemarin?".
function formatTimeRelative(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const menit = Math.floor((Date.now() - d.getTime()) / 60000);
  if (menit < 1) return "baru saja";
  if (menit < 60) return `${menit} menit lalu`;
  const jam = Math.floor(menit / 60);
  if (jam < 24) return `${jam} jam lalu`;
  const hari = Math.floor(jam / 24);
  if (hari < 7) return `${hari} hari lalu`;
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);
}

const STATUS_STEPS = ["pending_payment", "paid", "processing", "shipped", "delivered", "completed"];
// Ambil di toko: tidak ada kurir, jadi "Dikirim" dan "Sampai" diganti satu
// langkah "Siap diambil".
const STATUS_STEPS_AMBIL = ["pending_payment", "paid", "processing", "ready_pickup", "completed"];
const STATUS_LABEL: Record<string, string> = {
  pending_payment: "Menunggu Pembayaran",
  paid: "Sudah Dibayar",
  processing: "Diproses",
  shipped: "Dikirim",
  delivered: "Sampai",
  ready_pickup: "Siap Diambil",
  completed: "Selesai",
  cancelled: "Dibatalkan",
  expired: "Kadaluarsa",
};
// Label ringkas untuk stepper 6-kolom di mobile — max 1 kata pendek supaya
// tidak overflow / wrap ke 2 baris di iPhone SE (320px).
const STATUS_STEP_LABEL: Record<string, string> = {
  pending_payment: "Bayar",
  paid: "Dibayar",
  processing: "Diproses",
  shipped: "Dikirim",
  delivered: "Sampai",
  ready_pickup: "Siap",
  completed: "Selesai",
};

// Icon per step — pattern Tokopedia/Shopee. Bayar=Wallet, Dibayar=Receipt
// (bukti bayar), Diproses=Package (dus di-pack), Dikirim=Truck, Sampai=
// PackageCheck (barang tiba), Selesai=Sparkles (celebratory).
// Passed step tetap tampil icon-nya (bukan Check universal) — lebih clear
// jejak progress-nya.
const STATUS_STEP_ICON: Record<string, LucideIcon> = {
  pending_payment: Wallet,
  paid: Receipt,
  processing: Package,
  shipped: Truck,
  delivered: PackageCheck,
  ready_pickup: Store,
  completed: Sparkles,
};

function formatDateFull(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("id-ID", {
    day: "2-digit", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

// Selisih hari (bulat ke bawah) antara now dan iso timestamp. Return 0 kalau
// hari yang sama (baru saja tag delivered).
function daysSince(iso?: string): number {
  if (!iso) return 0;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 0;
  const diffMs = Date.now() - then;
  return Math.max(0, Math.floor(diffMs / (24 * 60 * 60 * 1000)));
}

export function PesananDetail() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<CustomerOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  // Modal states — marketplace-style: (1) confirmation modal, (2) review composer
  // muncul otomatis setelah konfirmasi sukses supaya customer langsung kasih
  // ulasan mumpung habis unboxing. Cegah "reminder review" via push nanti.
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  // Sprint 1 (30 Jul 2026): customer bisa cancel + retry payment sendiri
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [complaintOpen, setComplaintOpen] = useState(false);

  const load = () => {
    if (!id) return;
    setLoading(true);
    ordersApi.getDetail(id)
      .then(setOrder)
      .catch((err) => setError(err instanceof Error ? err.message : "Gagal load"))
      .finally(() => setLoading(false));
  };
  useEffect(load, [id]);

  const submitCancel = async () => {
    if (!id || cancelling) return;
    setCancelling(true);
    try {
      const updated = await ordersApi.cancelPending(id);
      setOrder(updated);
      setCancelOpen(false);
      toast.success("Pesanan dibatalkan");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal batalkan");
    } finally {
      setCancelling(false);
    }
  };

  const doRetryPayment = async () => {
    if (!id || retrying) return;
    setRetrying(true);
    try {
      const updated = await ordersApi.retryPayment(id);
      setOrder(updated);
      toast.success("Link bayar baru siap. Klik 'Bayar Sekarang'.");
      // Auto redirect ke payment_url baru kalau ada (customer klik sekali)
      if (updated.payment.payment_url && !updated.payment.payment_url.startsWith("stub-")) {
        window.open(updated.payment.payment_url, "_blank", "noopener");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal buat link baru");
    } finally {
      setRetrying(false);
    }
  };

  const submitConfirm = async () => {
    if (!id || confirming) return;
    setConfirming(true);
    try {
      const updated = await ordersApi.confirmReceived(id);
      setOrder(updated);
      setConfirmOpen(false);
      // Auto-open review composer — pattern Tokopedia/Shopee: kasih ulasan
      // langsung setelah selesai, mumpung memori unboxing masih fresh.
      setReviewOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal konfirmasi");
    } finally {
      setConfirming(false);
    }
  };

  if (loading) return <div className="max-w-3xl mx-auto p-6 text-center text-ink-500">Memuat…</div>;
  if (error || !order) {
    return (
      <div className="max-w-3xl mx-auto p-6 text-center py-16">
        <AlertCircle size={40} className="mx-auto text-cherry-600 mb-3" />
        <p className="text-sm font-semibold text-cherry-600">{error || "Pesanan tidak ditemukan"}</p>
        <Link to="/pesanan" className="inline-block mt-4 text-sm text-cherry-500 underline">
          Kembali ke daftar pesanan
        </Link>
      </div>
    );
  }

  const isCancelled = order.ecom_status === "cancelled" || order.ecom_status === "expired";
  const ambil = order.fulfillment === "pickup";
  const langkah = ambil ? STATUS_STEPS_AMBIL : STATUS_STEPS;
  const currentStepIdx = langkah.indexOf(order.ecom_status);
  const isPaid = ["paid", "processing", "shipped", "delivered", "ready_pickup", "completed"].includes(order.ecom_status);
  const isPendingPayment = order.ecom_status === "pending_payment";
  // Kurir sudah tandai sampai — customer boleh konfirmasi. Termasuk state
  // `shipped` untuk kasus kurir Bu Santi tanpa Biteship webhook (Bu Santi
  // set resi manual, customer terima duluan, admin belum sempat mark
  // delivered). Cegah customer stuck menunggu status berubah.
  const canConfirmReceive = order.ecom_status === "delivered" || order.ecom_status === "shipped";
  const deliveredDaysAgo = daysSince(order.ecom_delivered_at);

  return (
    <div className="max-w-3xl mx-auto p-4">
      <Link to="/pesanan" className="inline-flex items-center gap-2 text-sm text-ink-700 hover:text-ink-900 mb-4">
        <ArrowLeft size={16} /> Kembali ke daftar
      </Link>

      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-xs text-ink-500">No. Pesanan</p>
          <p className="text-sm font-bold text-ink-900 font-mono">{order.id.slice(0, 8)}</p>
        </div>
        <button
          onClick={() => {
            navigator.clipboard.writeText(order.id);
            toast.success("No. pesanan disalin");
          }}
          className="text-xs text-cherry-500 hover:text-cherry-600 inline-flex items-center gap-1"
        >
          <Copy size={12} /> Salin ID
        </button>
      </div>

      {/* Status stepper */}
      <div className="bg-white border border-cherry-200 rounded-2xl p-4 mb-4">
        {isCancelled ? (
          <div className="text-center py-4">
            <AlertCircle size={32} className="mx-auto text-ink-500 mb-2" />
            <p className="text-sm font-bold text-ink-700">{STATUS_LABEL[order.ecom_status]}</p>
            <p className="text-xs text-ink-500 mt-1">Order ini tidak dilanjutkan</p>
          </div>
        ) : (
          <div className="flex items-center gap-1">
            {langkah.map((s, i) => {
              const passed = i < currentStepIdx;
              const current = i === currentStepIdx;
              const StepIcon = STATUS_STEP_ICON[s] || Package;
              return (
                <div key={s} className="flex-1 flex flex-col items-center gap-1">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                      current
                        ? "bg-cherry-500 text-white shadow-md shadow-cherry-500/30 ring-4 ring-cherry-100"
                        : passed
                        ? "bg-cherry-500 text-white"
                        : "bg-cherry-50 text-cherry-300"
                    }`}
                    aria-label={STATUS_STEP_LABEL[s]}
                    aria-current={current ? "step" : undefined}
                  >
                    <StepIcon size={16} strokeWidth={2} aria-hidden="true" />
                  </div>
                  <p className={`text-[10px] sm:text-xs text-center leading-tight ${
                    current ? "font-black text-cherry-500" : passed ? "text-ink-700" : "text-ink-500"
                  }`}>
                    {STATUS_STEP_LABEL[s]}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Panel konfirmasi barang diterima — muncul saat status delivered
          atau shipped (kalau resi manual, kurir sudah sampai tapi Biteship
          webhook tidak fire). CTA utama halaman ini saat step 5. */}
      {canConfirmReceive && (
        <div className="bg-gradient-to-br from-cherry-50 to-white border border-cherry-200 rounded-2xl p-4 mb-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-cherry-500 flex items-center justify-center shrink-0">
              <PackageCheck size={20} className="text-white" aria-hidden="true" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-black text-ink-900">
                Barang sudah sampai?
              </p>
              <p className="text-xs text-ink-700 leading-relaxed mt-1">
                {order.ecom_status === "delivered"
                  ? `Kurir sudah menandai pesanan sampai${
                      deliveredDaysAgo > 0 ? ` ${deliveredDaysAgo} hari lalu` : " hari ini"
                    }. Cek dulu barangnya, lalu konfirmasi supaya pesanan selesai.`
                  : "Kalau kurir sudah kasih paketmu dan barangnya sesuai, klik tombol di bawah untuk tandai selesai."}
              </p>
              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                disabled={confirming}
                className="mt-3 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-black text-white bg-gradient-to-r from-cherry-500 to-cherry-600 hover:from-cherry-600 hover:to-cherry-700 disabled:opacity-60 disabled:cursor-not-allowed shadow-md active:scale-[0.98] transition-transform"
              >
                {confirming ? (
                  <>
                    <Clock size={14} className="animate-spin" aria-hidden="true" />
                    Memproses…
                  </>
                ) : (
                  <>
                    <Check size={14} aria-hidden="true" />
                    Ya, Barang Diterima
                  </>
                )}
              </button>
              {order.ecom_status === "delivered" && (
                <>
                  <p className="text-xs text-ink-500 mt-2 leading-snug">
                    Kalau tidak konfirmasi dalam 7 hari, pesanan akan otomatis
                    ditandai selesai.
                  </p>
                  <button
                    type="button"
                    onClick={() => setComplaintOpen(true)}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-ink-500 hover:text-amber-600"
                  >
                    <AlertCircle size={12} aria-hidden="true" />
                    Ada masalah dengan pesanan?
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Panel selesai — customer sudah konfirmasi (atau auto-complete). */}
      {order.ecom_status === "completed" && (
        <div className="bg-cherry-50 border border-cherry-200 rounded-2xl p-4 mb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-cherry-500 flex items-center justify-center shrink-0">
              <Check size={20} className="text-white" aria-hidden="true" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-black text-ink-900">Pesanan Selesai</p>
              <p className="text-xs text-ink-700 mt-1">
                Terima kasih sudah belanja di Toko Bahan Kue Santi. Jangan
                lupa tulis ulasan untuk produk yang kamu beli.
              </p>
              <button
                type="button"
                onClick={() => setComplaintOpen(true)}
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-ink-500 hover:text-amber-600"
              >
                <AlertCircle size={12} aria-hidden="true" />
                Ada masalah dengan pesanan?
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payment action untuk pending_payment */}
      {isPendingPayment && (
        <div className="bg-amber-50 border border-amber-500/30 rounded-2xl p-4 mb-4">
          <div className="flex items-start gap-3">
            <Clock size={18} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-bold text-ink-900">Menunggu Pembayaran</p>
              {order.payment.expired_at && (
                <p className="text-xs text-ink-500 mt-0.5">
                  Bayar sebelum {formatDateFull(order.payment.expired_at)}
                </p>
              )}
              {order.payment.mode === "pg" && order.payment.payment_url ? (
                <div className="mt-3">
                  {order.payment.channel && (
                    <p className="text-xs text-ink-700 mb-3">
                      Metode: <span className="font-bold uppercase">{order.payment.channel}</span>
                    </p>
                  )}
                  {/* Primary — full-width gradient cherry, sama pattern
                      dengan modal CTA (shadow soft cherry-500/20) */}
                  <a
                    href={order.payment.payment_url}
                    target="_blank"
                    rel="noopener"
                    className="w-full h-12 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-black text-white bg-gradient-to-r from-cherry-500 to-cherry-600 hover:from-cherry-600 hover:to-cherry-700 shadow-lg shadow-cherry-500/20 active:scale-[0.98] transition-transform"
                  >
                    <CreditCard size={16} aria-hidden="true" />
                    Bayar Sekarang
                  </a>
                  {/* Secondary — text link below, sama pattern dengan
                      "Nanti Saja" di modal (tanpa border, muted text) */}
                  <div className="flex items-center justify-center gap-4 mt-3">
                    <button
                      type="button"
                      onClick={doRetryPayment}
                      disabled={retrying}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-500 hover:text-cherry-600 disabled:opacity-40"
                    >
                      {retrying ? (
                        <>
                          <Clock size={12} className="animate-spin" aria-hidden="true" />
                          Memuat…
                        </>
                      ) : (
                        "Link kadaluarsa? Buat ulang"
                      )}
                    </button>
                    <span className="text-ink-300" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setCancelOpen(true)}
                      disabled={cancelling}
                      className="text-xs font-bold text-ink-500 hover:text-cherry-600 disabled:opacity-40"
                    >
                      Batalkan pesanan
                    </button>
                  </div>
                </div>
              ) : (
                <TransferManual
                  order={order}
                  onUploaded={setOrder}
                  onCancel={() => setCancelOpen(true)}
                  cancelling={cancelling}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Items */}
      <div className="bg-white border border-cherry-200 rounded-2xl overflow-hidden mb-4">
        <div className="px-4 py-3 border-b border-cherry-100">
          <p className="text-xs font-black uppercase tracking-wider text-ink-500">
            Rincian Barang ({order.items.length})
          </p>
        </div>
        {order.items.map((it) => (
          <div key={it.product_id} className="flex items-center gap-3 px-4 py-3 border-b border-cherry-100 last:border-0">
            <div className="w-12 h-12 rounded-lg bg-cherry-50 flex items-center justify-center shrink-0">
              {it.image ? (
                // eslint-disable-next-line jsx-a11y/alt-text
                <img src={it.image} alt="" className="w-full h-full object-cover rounded-lg" />
              ) : (
                <Package size={20} className="text-cherry-300" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-ink-900 truncate">{it.name}</p>
              <p className="text-xs text-ink-500">
                {it.quantity} × {formatRp(it.unit_price)}
              </p>
            </div>
            <p className="text-sm font-bold text-ink-900 shrink-0">{formatRp(it.subtotal)}</p>
          </div>
        ))}
      </div>

      {/* Ambil di toko — menggantikan alamat + kurir + resi. */}
      {ambil && <KartuAmbil order={order} />}

      {/* Shipping */}
      {!ambil && (
      <div className="bg-white border border-cherry-200 rounded-2xl p-4 mb-4">
        <div className="flex items-center gap-2 mb-3">
          <MapPin size={16} className="text-cherry-500" />
          <p className="text-sm font-bold text-ink-900">Alamat Pengiriman</p>
        </div>
        <p className="text-sm font-bold text-ink-900">
          {order.shipping.address.recipient_name} · {order.shipping.address.label}
        </p>
        <p className="text-xs text-ink-500 mb-1">{order.shipping.address.recipient_phone}</p>
        <p className="text-sm text-ink-700 leading-snug mb-3">
          {order.shipping.address.street_address}, {order.shipping.address.subdistrict},{" "}
          {order.shipping.address.district}, {order.shipping.address.city},{" "}
          {order.shipping.address.province} {order.shipping.address.zipcode}
        </p>
        <div className="flex items-center gap-3 pt-3 border-t border-cherry-100">
          <div className="w-9 h-9 rounded-lg bg-cherry-50 border border-cherry-100 flex items-center justify-center shrink-0">
            <Truck size={16} className="text-cherry-500" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-ink-900 truncate">
              {order.shipping.courier} · {order.shipping.service_name}
            </p>
            <p className="text-xs text-ink-500">Estimasi {formatETD(order.shipping.etd)}</p>
          </div>
        </div>
        {order.shipping.awb && (
          <div className="mt-3 pt-3 border-t border-cherry-100">
            <div className="flex items-center justify-between mb-2">
              <div>
                <p className="text-xs text-ink-500">No. Resi</p>
                <p className="text-sm font-bold text-ink-900 font-mono">{order.shipping.awb}</p>
              </div>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(order.shipping.awb || "");
                  toast.success("Resi disalin");
                }}
                className="text-xs text-cherry-500 hover:text-cherry-600 inline-flex items-center gap-1"
              >
                <Copy size={12} aria-hidden="true" /> Salin
              </button>
            </div>
            {/* Peristiwa terakhir dari kurir, langsung di halaman ini —
                pertanyaan "sampai mana?" dijawab tanpa perlu membuka apa pun.
                Halaman lacak menyajikan riwayat lengkapnya. */}
            <PeristiwaTerakhir orderId={order.id} />
            {/* Lacak paket sekarang di DALAM aplikasi. Dulu tombol ini
                melempar keluar ke track.biteship.com — halaman berbahasa
                Inggris, tanpa merek toko, dan tanpa jalan kembali. Tautan
                resmi kurir tetap tersedia di halaman lacak sebagai cadangan. */}
            <Link
              to={`/pesanan/${order.id}/lacak`}
              className="inline-flex items-center gap-1.5 mt-1 min-h-11 px-4 rounded-xl text-sm font-bold text-cherry-600 border border-cherry-200 active:scale-[0.98]"
            >
              <Truck size={14} aria-hidden="true" />
              Lacak Paket
            </Link>
          </div>
        )}
      </div>
      )}

      {/* Payment summary */}
      <div className="bg-white border border-cherry-200 rounded-2xl p-4">
        <p className="text-xs font-black uppercase tracking-wider text-ink-500 mb-3">
          Ringkasan Pembayaran
        </p>
        <dl className="text-sm space-y-2">
          <div className="flex justify-between">
            <dt className="text-ink-700">Subtotal</dt>
            <dd className="text-ink-900">{formatRp(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-700">Ongkir</dt>
            <dd className="text-ink-900">{ambil ? "Ambil di toko" : formatRp(order.shipping_cost)}</dd>
          </div>
          <div className="flex justify-between pt-2 border-t border-cherry-100">
            <dt className="text-base font-black text-ink-900">Total</dt>
            <dd className="text-lg font-black text-cherry-500">{formatRp(order.total)}</dd>
          </div>
        </dl>
        {isPaid && order.payment.paid_at && (
          <p className="text-xs text-cherry-600 font-bold mt-3 flex items-center gap-1">
            <Check size={12} />
            Dibayar {formatDateFull(order.payment.paid_at)}
          </p>
        )}
      </div>

      {/* Modal konfirmasi terima — ganti native window.confirm dengan UI
          on-brand + touch target 44px+ + escape via backdrop/X/Cancel. */}
      {confirmOpen && (
        <ConfirmReceivedModal
          confirming={confirming}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={submitConfirm}
        />
      )}

      {/* Modal konfirmasi batalkan — destructive action, wajib explicit. */}
      {cancelOpen && (
        <CancelOrderModal
          cancelling={cancelling}
          onCancel={() => setCancelOpen(false)}
          onConfirm={submitCancel}
        />
      )}

      {/* Modal ajukan komplain — customer report barang rusak/salah/kurang */}
      {complaintOpen && order && (
        <ComplaintModal
          orderID={order.id}
          onClose={() => setComplaintOpen(false)}
        />
      )}

      {/* Modal review composer — auto-open setelah konfirmasi sukses. Per-item
          rating 5 bintang + comment opsional. Multi-item = scrollable list.
          Skip button "Nanti Saja" tanpa penalty. */}
      {reviewOpen && (
        <ReviewComposerModal
          order={order}
          onClose={() => setReviewOpen(false)}
        />
      )}
    </div>
  );
}

// ─── ConfirmReceivedModal ─────────────────────────────────────────────
// Ganti native window.confirm() supaya UX on-brand + support keyboard
// escape + backdrop click + loading state saat submit. Focus dikelola user
// via Tab — no auto-focus trap untuk sekarang.

function ConfirmReceivedModal({
  confirming,
  onCancel,
  onConfirm,
}: {
  confirming: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !confirming) onCancel();
    };
    document.addEventListener("keydown", onKey);
    // Cegah scroll background saat modal terbuka.
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [confirming, onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-ink-900/60 backdrop-blur-sm modal-fade-in"
        onClick={() => !confirming && onCancel()}
      />

      {/* Card — cleaner: soft cream cover di atas untuk illustration, konten
          di bawah dengan generous whitespace + tombol full-width bertingkat
          (primary CTA + text-link cancel), pola Tokopedia "Terima Barang". */}
      <div className="relative bg-white rounded-3xl shadow-2xl max-w-sm w-full overflow-hidden modal-scale-in">
        {/* Close X — floating di corner atas */}
        <button
          type="button"
          onClick={onCancel}
          disabled={confirming}
          aria-label="Tutup"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full flex items-center justify-center text-ink-500 bg-white/70 backdrop-blur hover:bg-white disabled:opacity-40"
        >
          <X size={16} aria-hidden="true" />
        </button>

        {/* Illustration cover — cream bg dengan icon besar yang lebih breathable.
            Ganti gradient hard-square dengan lingkaran soft. */}
        <div className="bg-gradient-to-b from-cherry-50 to-white pt-8 pb-4 flex items-center justify-center">
          <div className="relative">
            <div className="w-24 h-24 rounded-full bg-white flex items-center justify-center shadow-lg shadow-cherry-500/10">
              <PackageCheck size={44} className="text-cherry-500" strokeWidth={1.5} aria-hidden="true" />
            </div>
            {/* Decorative sparkle accents */}
            <Sparkles size={14} className="absolute -top-1 -right-1 text-amber-400 fill-amber-400" aria-hidden="true" />
            <Sparkles size={10} className="absolute -bottom-1 -left-2 text-amber-400 fill-amber-400" aria-hidden="true" />
          </div>
        </div>

        {/* Content */}
        <div className="px-6 pt-2 pb-6 text-center">
          <h2 id="confirm-title" className="text-xl font-black text-ink-900 mb-2">
            Barang sudah sampai?
          </h2>
          <p className="text-sm text-ink-500 leading-relaxed mb-6 max-w-xs mx-auto">
            Cek dulu paketmu. Kalau semua sesuai, konfirmasi supaya pesananmu selesai.
          </p>

          {/* Primary CTA — full-width, gradient, subtle shadow */}
          <button
            type="button"
            onClick={onConfirm}
            disabled={confirming}
            className="w-full h-12 rounded-xl text-sm font-black text-white bg-gradient-to-r from-cherry-500 to-cherry-600 hover:from-cherry-600 hover:to-cherry-700 shadow-lg shadow-cherry-500/20 active:scale-[0.98] transition-transform disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {confirming ? (
              <>
                <Clock size={14} className="animate-spin" aria-hidden="true" />
                Memproses…
              </>
            ) : (
              <>
                <Check size={16} strokeWidth={3} aria-hidden="true" />
                Ya, Barang Diterima
              </>
            )}
          </button>

          {/* Secondary — text link, no border, ringan */}
          <button
            type="button"
            onClick={onCancel}
            disabled={confirming}
            className="w-full mt-2 h-11 rounded-xl text-sm font-bold text-ink-500 hover:text-ink-700 hover:bg-cherry-50/50 disabled:opacity-40"
          >
            Nanti Dulu
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── ReviewComposerModal ──────────────────────────────────────────────
// Auto-open setelah konfirmasi terima. Per-item rating 1-5 bintang + comment
// opsional. Submit sekaligus semua item yang di-rating. Skip item tanpa
// bintang. Best-effort — 1 review gagal tidak block sisanya, cegah customer
// stuck kalau salah satu produk sudah pernah di-review sebelumnya.

interface DraftReview {
  rating: number;
  comment: string;
}

function ReviewComposerModal({
  order,
  onClose,
}: {
  order: CustomerOrderDetail;
  onClose: () => void;
}) {
  // Hanya item non-redeem (product_id valid) yang bisa di-review.
  const reviewableItems = order.items.filter((it) => it.product_id);
  const [drafts, setDrafts] = useState<Record<string, DraftReview>>(() =>
    Object.fromEntries(reviewableItems.map((it) => [it.product_id, { rating: 0, comment: "" }]))
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [submitting, onClose]);

  const setRating = (productId: string, rating: number) =>
    setDrafts((prev) => ({ ...prev, [productId]: { ...prev[productId], rating } }));
  const setComment = (productId: string, comment: string) =>
    setDrafts((prev) => ({ ...prev, [productId]: { ...prev[productId], comment } }));

  const rated = reviewableItems.filter((it) => drafts[it.product_id]?.rating > 0);

  const submitAll = async () => {
    if (rated.length === 0) {
      toast.error("Pilih dulu bintang untuk minimal 1 produk");
      return;
    }
    setSubmitting(true);
    let okCount = 0;
    let errCount = 0;
    await Promise.all(
      rated.map(async (it) => {
        const d = drafts[it.product_id];
        try {
          await accountApi.submitReview({
            product_id: it.product_id,
            rating: d.rating,
            comment: d.comment.trim() || undefined,
          });
          okCount++;
        } catch {
          errCount++;
        }
      })
    );
    setSubmitting(false);
    if (okCount > 0) {
      toast.success(`Terima kasih! ${okCount} ulasan terkirim`);
    }
    if (errCount > 0) {
      toast.error(`${errCount} ulasan gagal terkirim`);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-title"
    >
      <div
        className="absolute inset-0 bg-ink-900/60 backdrop-blur-sm modal-fade-in"
        onClick={() => !submitting && onClose()}
      />

      {/* Bottom sheet mobile, centered card desktop. Max 90vh + scroll body
          untuk multi-item. Pattern hero cover atas (soft) + body list +
          footer CTA — mirip Tokopedia "Beri Ulasan". */}
      <div className="relative bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col modal-sheet-in overflow-hidden">
        {/* Close X floating */}
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label="Tutup"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full flex items-center justify-center text-ink-500 bg-white/70 backdrop-blur hover:bg-white disabled:opacity-40"
        >
          <X size={16} aria-hidden="true" />
        </button>

        {/* Hero cover — soft cream gradient dengan star illustration.
            Sengaja soft supaya tidak kompetisi dengan star input di body. */}
        <div className="bg-gradient-to-b from-amber-50 to-white pt-7 pb-4 text-center shrink-0">
          <div className="relative inline-block mb-3">
            <div className="w-20 h-20 rounded-full bg-white flex items-center justify-center shadow-lg shadow-amber-400/20">
              <Star size={40} className="text-amber-400 fill-amber-400" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <Sparkles size={14} className="absolute -top-1 -right-1 text-amber-500 fill-amber-500" aria-hidden="true" />
            <Sparkles size={10} className="absolute -bottom-1 -left-2 text-amber-500 fill-amber-500" aria-hidden="true" />
          </div>
          <h2 id="review-title" className="text-xl font-black text-ink-900 mb-1 px-6">
            Bagaimana pengalamanmu?
          </h2>
          <p className="text-sm text-ink-500 leading-relaxed px-6 max-w-sm mx-auto">
            Ulasanmu bantu customer lain memilih dengan yakin.
          </p>
        </div>

        {/* Items list — scrollable, tanpa border card, pakai divider tipis
            supaya lebih clean & focus ke bintang. */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-2">
          {reviewableItems.map((it, idx) => {
            const draft = drafts[it.product_id] || { rating: 0, comment: "" };
            return (
              <div
                key={it.product_id}
                className={`py-4 ${idx > 0 ? "border-t border-cherry-100" : ""}`}
              >
                {/* Product row */}
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-12 h-12 rounded-xl bg-cherry-50 border border-cherry-100 shrink-0 overflow-hidden flex items-center justify-center">
                    {it.image ? (
                      // eslint-disable-next-line jsx-a11y/alt-text
                      <img src={it.image} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Package size={18} className="text-cherry-300" aria-hidden="true" />
                    )}
                  </div>
                  <p className="flex-1 min-w-0 text-sm font-bold text-ink-900 line-clamp-2">{it.name}</p>
                </div>

                {/* Star rating — centered, larger stars, label di bawah */}
                <div className="flex flex-col items-center gap-1 mb-3">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(it.product_id, n)}
                        disabled={submitting}
                        aria-label={`${n} bintang`}
                        aria-pressed={draft.rating >= n}
                        className="w-11 h-11 flex items-center justify-center active:scale-90 transition-transform"
                      >
                        <Star
                          size={28}
                          strokeWidth={1.5}
                          className={
                            draft.rating >= n
                              ? "fill-amber-400 text-amber-400"
                              : "fill-transparent text-cherry-200"
                          }
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>
                  <span className={`text-xs font-bold h-4 ${draft.rating > 0 ? "text-amber-600" : "text-ink-500"}`}>
                    {draft.rating === 5 ? "Sempurna" :
                     draft.rating === 4 ? "Bagus" :
                     draft.rating === 3 ? "Cukup" :
                     draft.rating === 2 ? "Kurang" :
                     draft.rating === 1 ? "Buruk" :
                     "Ketuk bintang untuk beri rating"}
                  </span>
                </div>

                {/* Comment — muncul progressive setelah pilih bintang */}
                {draft.rating > 0 && (
                  <textarea
                    value={draft.comment}
                    onChange={(e) => setComment(it.product_id, e.target.value)}
                    disabled={submitting}
                    placeholder="Ceritakan pengalamanmu (opsional)"
                    rows={2}
                    maxLength={500}
                    className="w-full px-3 py-2.5 rounded-xl border border-cherry-200 text-sm bg-cherry-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30 focus:border-cherry-400 resize-none transition-colors"
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Footer — primary full-width + text-link secondary. Sama pola
            dengan ConfirmReceivedModal, konsisten across page. */}
        <div className="px-5 sm:px-6 pt-3 pb-4 border-t border-cherry-100 shrink-0 bg-white">
          <button
            type="button"
            onClick={submitAll}
            disabled={submitting || rated.length === 0}
            className="w-full h-12 rounded-xl text-sm font-black text-white bg-gradient-to-r from-cherry-500 to-cherry-600 hover:from-cherry-600 hover:to-cherry-700 shadow-lg shadow-cherry-500/20 active:scale-[0.98] transition-transform disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Clock size={14} className="animate-spin" aria-hidden="true" />
                Mengirim…
              </>
            ) : rated.length === 0 ? (
              "Kirim Ulasan"
            ) : (
              `Kirim ${rated.length} Ulasan`
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="w-full mt-2 h-11 rounded-xl text-sm font-bold text-ink-500 hover:text-ink-700 hover:bg-cherry-50/50 disabled:opacity-40"
          >
            Nanti Saja
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── CancelOrderModal ─────────────────────────────────────────────────
// Destructive action modal — batalkan order pending. Warning tone amber
// (bukan cherry karena bukan CTA utama). Copy jujur: setelah dibatalkan
// tidak bisa dibuka lagi.
function CancelOrderModal({
  cancelling,
  onCancel,
  onConfirm,
}: {
  cancelling: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !cancelling) onCancel();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [cancelling, onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-title"
    >
      <div
        className="absolute inset-0 bg-ink-900/60 backdrop-blur-sm modal-fade-in"
        onClick={() => !cancelling && onCancel()}
      />
      <div className="relative bg-white rounded-3xl shadow-2xl max-w-sm w-full overflow-hidden modal-scale-in">
        <button
          type="button"
          onClick={onCancel}
          disabled={cancelling}
          aria-label="Tutup"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full flex items-center justify-center text-ink-500 bg-white/70 backdrop-blur hover:bg-white disabled:opacity-40"
        >
          <X size={16} aria-hidden="true" />
        </button>

        {/* Hero — amber warning tone */}
        <div className="bg-gradient-to-b from-amber-50 to-white pt-8 pb-4 flex items-center justify-center">
          <div className="w-24 h-24 rounded-full bg-white flex items-center justify-center shadow-lg shadow-amber-500/10">
            <AlertCircle size={44} className="text-amber-500" strokeWidth={1.5} aria-hidden="true" />
          </div>
        </div>

        <div className="px-6 pt-2 pb-6 text-center">
          <h2 id="cancel-title" className="text-xl font-black text-ink-900 mb-2">
            Batalkan pesanan?
          </h2>
          <p className="text-sm text-ink-500 leading-relaxed mb-6 max-w-xs mx-auto">
            Kalau sudah dibatalkan, pesanan ini tidak bisa dilanjutkan lagi.
            Kamu bisa buat pesanan baru kapan saja.
          </p>

          {/* Primary destructive di atas — highlight amber (bukan cherry
              karena action ini tidak "sukses", tapi warning) */}
          <button
            type="button"
            onClick={onConfirm}
            disabled={cancelling}
            className="w-full h-12 rounded-xl text-sm font-black text-white bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 shadow-lg shadow-amber-500/20 active:scale-[0.98] transition-transform disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {cancelling ? (
              <>
                <Clock size={14} className="animate-spin" aria-hidden="true" />
                Membatalkan…
              </>
            ) : (
              <>
                <X size={16} strokeWidth={3} aria-hidden="true" />
                Ya, Batalkan
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={cancelling}
            className="w-full mt-2 h-11 rounded-xl text-sm font-bold text-ink-500 hover:text-ink-700 hover:bg-cherry-50/50 disabled:opacity-40"
          >
            Tidak Jadi
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── ComplaintModal ───────────────────────────────────────────────────
// Customer report barang rusak/salah/kurang. Bu Santi lihat + reply via
// admin panel. Reason dropdown + description + (optional) image upload
// URL list. Untuk sekarang skip image upload — bisa follow-up sprint.

const REASON_OPTIONS: { value: ComplaintReason; label: string; desc: string }[] = [
  { value: "barang_rusak", label: "Barang rusak", desc: "Kemasan penyok, bocor, atau isi rusak" },
  { value: "barang_salah", label: "Barang salah", desc: "Bukan produk yang dipesan" },
  { value: "barang_kurang", label: "Barang tidak lengkap", desc: "Jumlah kurang dari yang dipesan" },
  { value: "lainnya", label: "Lainnya", desc: "Masalah lain — jelaskan di deskripsi" },
];

function ComplaintModal({
  orderID,
  onClose,
}: {
  orderID: string;
  onClose: () => void;
}) {
  const [reason, setReason] = useState<ComplaintReason | "">("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [submitting, onClose]);

  const submit = async () => {
    if (!reason) {
      toast.error("Pilih jenis masalah dulu");
      return;
    }
    if (description.trim().length < 10) {
      toast.error("Deskripsi minimal 10 karakter");
      return;
    }
    setSubmitting(true);
    try {
      await complaintApi.submit({
        order_id: orderID,
        reason,
        description: description.trim(),
      });
      toast.success("Komplain terkirim. Admin akan balas dalam 1×24 jam.");
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal kirim komplain");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="complaint-title"
    >
      <div
        className="absolute inset-0 bg-ink-900/60 backdrop-blur-sm modal-fade-in"
        onClick={() => !submitting && onClose()}
      />
      <div className="relative bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col modal-sheet-in overflow-hidden">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label="Tutup"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full flex items-center justify-center text-ink-500 bg-white/70 backdrop-blur hover:bg-white disabled:opacity-40"
        >
          <X size={16} aria-hidden="true" />
        </button>

        {/* Hero — amber tone (bukan celebration) */}
        <div className="bg-gradient-to-b from-amber-50 to-white pt-7 pb-4 text-center shrink-0">
          <div className="w-20 h-20 mx-auto mb-3 rounded-full bg-white flex items-center justify-center shadow-lg shadow-amber-400/15">
            <AlertCircle size={40} className="text-amber-500" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <h2 id="complaint-title" className="text-xl font-black text-ink-900 mb-1 px-6">
            Ada masalah dengan pesanan?
          </h2>
          <p className="text-sm text-ink-500 leading-relaxed px-6 max-w-sm mx-auto">
            Ceritakan detailnya, tim kami akan bantu selesaikan.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4">
          {/* Reason radio cards */}
          <p className="text-xs font-black uppercase tracking-wider text-ink-500 mb-2">
            Jenis Masalah
          </p>
          <div className="flex flex-col gap-2 mb-5">
            {REASON_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setReason(opt.value)}
                disabled={submitting}
                className={`flex items-start gap-3 px-3 py-3 rounded-xl border-2 text-left min-h-[64px] ${
                  reason === opt.value
                    ? "border-amber-500 bg-amber-50"
                    : "border-cherry-100 bg-white hover:border-cherry-300"
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full border-2 shrink-0 mt-0.5 flex items-center justify-center ${
                    reason === opt.value ? "border-amber-500 bg-amber-500" : "border-cherry-300 bg-white"
                  }`}
                  aria-hidden="true"
                >
                  {reason === opt.value && <Check size={12} className="text-white" strokeWidth={3} />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-black text-ink-900">{opt.label}</p>
                  <p className="text-xs text-ink-500 mt-0.5">{opt.desc}</p>
                </div>
              </button>
            ))}
          </div>

          {/* Description */}
          <p className="text-xs font-black uppercase tracking-wider text-ink-500 mb-2">
            Deskripsi Detail
          </p>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={submitting}
            placeholder="Ceritakan detail masalahnya. Semakin jelas, semakin cepat kami bantu."
            rows={4}
            maxLength={1000}
            className="w-full px-3 py-2.5 rounded-xl border border-cherry-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-cherry-500/30 focus:border-cherry-400 resize-none"
          />
          <p className="text-xs text-ink-500 mt-1 text-right">
            {description.length} / 1000
          </p>
        </div>

        <div className="px-5 sm:px-6 pt-3 pb-4 border-t border-cherry-100 shrink-0 bg-white">
          <button
            type="button"
            onClick={submit}
            disabled={submitting || !reason || description.trim().length < 10}
            className="w-full h-12 rounded-xl text-sm font-black text-white bg-gradient-to-r from-cherry-500 to-cherry-600 hover:from-cherry-600 hover:to-cherry-700 shadow-lg shadow-cherry-500/20 active:scale-[0.98] transition-transform disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Clock size={14} className="animate-spin" aria-hidden="true" />
                Mengirim…
              </>
            ) : (
              "Kirim Komplain"
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="w-full mt-2 h-11 rounded-xl text-sm font-bold text-ink-500 hover:text-ink-700 hover:bg-cherry-50/50 disabled:opacity-40"
          >
            Batal
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── KartuAmbil ───────────────────────────────────────────────────────
// Pesanan ambil di toko: ke mana datang, kapan, dan yang terpenting, BOLEH
// datang sekarang atau belum. Datang sebelum "Siap diambil" berarti customer
// menunggu di toko sementara barangnya belum disiapkan.
function KartuAmbil({ order }: { order: CustomerOrderDetail }) {
  const p = order.pickup;
  const st = order.ecom_status;
  const siap = st === "ready_pickup";
  const selesai = st === "completed";
  const belumBayar = st === "pending_payment";
  const batal = st === "cancelled" || st === "expired";
  return (
    <div className="bg-white border border-cherry-200 rounded-2xl p-4 mb-4">
      <div className="flex items-center gap-2 mb-3">
        <Store size={16} className="text-cherry-500" aria-hidden="true" />
        <p className="text-sm font-bold text-ink-900">Ambil di Toko</p>
      </div>

      {!batal && (
        <div className={`rounded-xl p-3 mb-3 text-sm ${
          siap ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
          : selesai ? "bg-cherry-50 border border-cherry-100 text-ink-700"
          : "bg-amber-50 border border-amber-200 text-amber-900"
        }`} role="status">
          {siap ? (
            <>
              <p className="font-black">Pesananmu siap diambil.</p>
              <p className="mt-0.5">
                Sebutkan nomor pesanan <b className="font-mono">{order.id.slice(0, 8)}</b> ke kasir.
              </p>
            </>
          ) : selesai ? (
            <p className="font-bold">Pesanan sudah diambil. Terima kasih!</p>
          ) : belumBayar ? (
            <p>Selesaikan pembayaran dulu. Setelah itu pesanan kami siapkan.</p>
          ) : (
            <p>
              <b>Belum bisa diambil.</b> Pesananmu sedang kami siapkan. Kami kabari lewat email
              begitu siap, jadi kamu tidak perlu menunggu di toko.
            </p>
          )}
        </div>
      )}

      {p && (
        <div className="text-sm">
          <p className="font-black text-ink-900">{p.store_name}</p>
          {p.address && (
            <p className="mt-1 flex items-start gap-1.5 text-ink-700">
              <MapPin size={14} className="text-cherry-500 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{p.address}</span>
            </p>
          )}
          {p.opening_hours && (
            <p className="mt-1 flex items-start gap-1.5 text-ink-700">
              <Clock size={14} className="text-cherry-500 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{p.opening_hours}</span>
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {p.latitude != null && p.longitude != null && (
              <a href={`https://www.google.com/maps/dir/?api=1&destination=${p.latitude},${p.longitude}`}
                target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl text-sm font-bold text-cherry-600 border border-cherry-200">
                <Navigation size={14} aria-hidden="true" /> Petunjuk arah
              </a>
            )}
            {p.phone && (
              <a href={`https://wa.me/${nomorWA(p.phone)}`} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl text-sm font-bold text-cherry-600 border border-cherry-200">
                <Phone size={14} aria-hidden="true" /> Tanya toko
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function nomorWA(p: string) {
  const d = p.replace(/\D/g, "");
  if (d.startsWith("62")) return d;
  if (d.startsWith("0")) return "62" + d.slice(1);
  return d;
}
