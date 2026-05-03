"use client";

import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
import BrandLogo from "./BrandLogo";

interface Props {
  onLogin: (id: string) => void;
}

export default function LoginPage({ onLogin }: Props) {
  const [id, setId] = useState("");
  const [error, setError] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = id.trim();
    if (!trimmed) {
      setError("Please enter your ID");
      return;
    }
    if (trimmed.length < 3) {
      setError("ID must be at least 3 characters");
      return;
    }
    onLogin(trimmed);
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden"
      style={{
        background:
          "radial-gradient(ellipse 80% 60% at 30% 20%, #d8e6f3 0%, transparent 60%), " +
          "radial-gradient(ellipse 70% 50% at 80% 90%, #fee2e2 0%, transparent 60%), " +
          "linear-gradient(180deg, #f6f8fb 0%, #ffffff 100%)",
      }}
    >
      {/* Decorative floating ribbons */}
      <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-blue-200/30 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-red-200/30 blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-md">
        <div className="bg-white/90 backdrop-blur-xl border border-white shadow-2xl rounded-2xl p-10">
          <div className="flex flex-col items-center text-center mb-8">
            <div className="w-20 h-20 rounded-2xl shadow-lg overflow-hidden mb-5 ring-1 ring-slate-200">
              <BrandLogo size={80} />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              WCGTX <span className="brand-text">PDF Master</span>
            </h1>
            <p className="text-sm text-slate-500 mt-1">Organization Edition</p>
          </div>

          <form onSubmit={submit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                ID
              </label>
              <input
                type="text"
                value={id}
                onChange={(e) => {
                  setId(e.target.value);
                  if (error) setError("");
                }}
                placeholder="e.g. j.smith"
                autoFocus
                spellCheck={false}
                autoComplete="off"
                className="w-full px-4 py-3 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 outline-none focus:border-brand-500 focus:ring-4 focus:ring-blue-100 transition shadow-sm"
              />
              {error && (
                <p className="text-xs text-red-600 mt-2 flex items-center gap-1">
                  {error}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl text-white font-semibold shadow-lg shadow-blue-200 hover:shadow-xl hover:shadow-blue-300 transition-all active:scale-[0.98] flex items-center justify-center gap-2 group"
              style={{ background: "linear-gradient(180deg, #134e89 0%, #0c4a6e 100%)" }}
            >
              Continue
              <ArrowRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-slate-500 mt-6">
          © {new Date().getFullYear()} Wellness &amp; Care Group of Texas
        </p>
      </div>
    </div>
  );
}
