import Sidebar from "@/components/Sidebar";
import SyncStatus from "@/components/SyncStatus";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3">
          <h1 className="text-lg font-semibold text-cocoa">Selamat datang kembali</h1>
          <SyncStatus />
        </header>
        <main className="flex-1 p-5">{children}</main>
      </div>
    </div>
  );
}
