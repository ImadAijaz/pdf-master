"use client";

import React, { useEffect, useState } from "react";
import { Modal } from "./Modals";
import { Lock, Eye, EyeOff, ShieldCheck, KeyRound } from "lucide-react";

interface Props {
  open: boolean;
  mode: "set" | "unlock";
  fileName?: string;
  errorMessage?: string;
  onCancel: () => void;
  onConfirm: (password: string) => void | Promise<void>;
}

/**
 * Password input modal used for two flows:
 *  - mode="set"    : user picks a password to encrypt the current PDF.
 *  - mode="unlock" : user enters the password for an encrypted PDF being opened.
 */
export default function PasswordModal({
  open, mode, fileName, errorMessage, onCancel, onConfirm,
}: Props) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPassword("");
      setConfirm("");
      setShow(false);
      setLocalError(null);
    }
  }, [open]);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (password.length < 4) {
      setLocalError("Password must be at least 4 characters.");
      return;
    }
    if (mode === "set" && password !== confirm) {
      setLocalError("Passwords don't match.");
      return;
    }
    setLocalError(null);
    onConfirm(password);
  };

  if (!open) return null;

  const title = mode === "set" ? "Protect PDF with a password" : "Password required";
  const errMsg = errorMessage || localError;

  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <form onSubmit={submit}>
        {mode === "set" && (
          <div className="flex items-start gap-3 mb-4 p-3 rounded-lg bg-blue-50 border border-blue-100">
            <ShieldCheck size={18} className="text-blue-600 mt-0.5 shrink-0" />
            <div className="text-sm text-slate-700">
              The downloaded PDF will require this password to open in any PDF reader.
              <strong className="block mt-1 text-slate-900">
                Save this password — there is no way to recover it if lost.
              </strong>
            </div>
          </div>
        )}

        {mode === "unlock" && (
          <div className="flex items-start gap-3 mb-4 p-3 rounded-lg bg-amber-50 border border-amber-100">
            <KeyRound size={18} className="text-amber-600 mt-0.5 shrink-0" />
            <div className="text-sm text-slate-700">
              {fileName ? <><span className="font-mono text-xs px-1.5 py-0.5 rounded bg-white border border-amber-200">{fileName}</span><span className="ml-2">is password-protected.</span></> : "This PDF is password-protected."}
              <span className="block text-slate-500 mt-1">Enter the password to open it.</span>
            </div>
          </div>
        )}

        <label className="block text-sm font-medium text-slate-700 mb-1.5">Password</label>
        <div className="relative mb-3">
          <input
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => { setPassword(e.target.value); setLocalError(null); }}
            placeholder="Enter password"
            autoFocus
            className="w-full px-3 py-2.5 pr-11 border border-slate-300 rounded-lg outline-none focus:border-brand-500 focus:ring-4 focus:ring-blue-100 text-slate-900 transition"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
            tabIndex={-1}
            title={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>

        {mode === "set" && (
          <>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Confirm password</label>
            <input
              type={show ? "text" : "password"}
              value={confirm}
              onChange={(e) => { setConfirm(e.target.value); setLocalError(null); }}
              placeholder="Re-enter password"
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg outline-none focus:border-brand-500 focus:ring-4 focus:ring-blue-100 text-slate-900 transition mb-3"
            />
          </>
        )}

        {errMsg && (
          <p className="text-xs text-red-600 mb-3">{errMsg}</p>
        )}

        <div className="flex justify-end gap-2 mt-2">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn">
            <Lock size={14} />
            {mode === "set" ? "Protect & Download" : "Unlock"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
