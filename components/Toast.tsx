"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

type ToastKind = "info" | "success" | "error";
interface ToastItem { id: number; kind: ToastKind; message: string }

const Ctx = createContext<{ push: (kind: ToastKind, message: string) => void } | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((kind: ToastKind, message: string) => {
    const id = Date.now() + Math.random();
    setItems((cur) => [...cur, { id, kind, message }]);
    setTimeout(() => setItems((cur) => cur.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <Ctx.Provider value={{ push }}>
      {children}
      <div className="fixed bottom-6 right-6 z-50 space-y-2 w-80">
        {items.map((t) => (
          <div key={t.id}
               className={`flex items-start gap-2 p-3 rounded-lg shadow-lg border bg-white ${
                 t.kind === "error" ? "border-red-300" :
                 t.kind === "success" ? "border-green-300" : "border-slate-200"}`}>
            {t.kind === "error" ? <AlertCircle size={18} className="text-red-600 mt-0.5" /> :
             t.kind === "success" ? <CheckCircle2 size={18} className="text-green-600 mt-0.5" /> :
             <Info size={18} className="text-blue-600 mt-0.5" />}
            <div className="text-sm text-slate-800 flex-1">{t.message}</div>
            <button className="text-slate-400 hover:text-slate-700"
                    onClick={() => setItems((c) => c.filter((x) => x.id !== t.id))}>
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("ToastProvider missing");
  return ctx;
}
