import { Suspense } from "react";
import PosClient from "@/components/PosClient";

export default function PosPage() {
  return (
    <Suspense fallback={<p className="p-4 text-slate-500">Memuat kasir...</p>}>
      <PosClient />
    </Suspense>
  );
}
