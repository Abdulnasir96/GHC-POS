"use client";
import { useState } from "react";
import { Printer } from "lucide-react";
import PrinterSettings from "./PrinterSettings";

export default function PrinterButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="flex h-11 items-center gap-2 rounded-xl bg-white px-3 text-sm font-medium text-slate-600 shadow-sm">
        <Printer size={16} /> Printer
      </button>
      {open && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-card bg-white p-5 sm:rounded-card">
            <PrinterSettings onClose={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
