export default function DashboardPage() {
  const cards = ["Penjualan hari ini", "Transaksi", "Pelanggan", "Rata-rata transaksi"];
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {cards.map((c) => (
        <div key={c} className="rounded-card bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">{c}</p>
          <p className="mt-2 text-2xl font-bold text-cocoa">Rp 0</p>
        </div>
      ))}
    </div>
  );
}
