"use client";

import React, { useRef, useState } from "react";
import SignatureCanvas from "react-signature-canvas";
import { X, Save, Trash2, Type as TypeIcon, Pen, Upload } from "lucide-react";
import { useStore } from "@/lib/store";

interface Props {
  open: boolean;
  onClose: () => void;
  onPick: (dataUrl: string) => void;
}

const fonts = ["'Caveat', cursive", "'Dancing Script', cursive", "'Pacifico', cursive", "'Great Vibes', cursive"];

export default function SignatureModal({ open, onClose, onPick }: Props) {
  const sigRef = useRef<SignatureCanvas>(null);
  const [tab, setTab] = useState<"draw" | "type" | "upload">("draw");
  const [typed, setTyped] = useState("");
  const [font, setFont] = useState(fonts[0]);
  const [color, setColor] = useState("#0f172a");
  const saved = useStore((s) => s.savedSignatures);
  const saveSig = useStore((s) => s.saveSignature);
  const deleteSig = useStore((s) => s.deleteSignature);

  if (!open) return null;

  const finalize = (data: string, persist: boolean) => {
    if (persist) saveSig(data);
    onPick(data);
    onClose();
  };

  const exportTyped = () => {
    if (!typed) return null;
    const canvas = document.createElement("canvas");
    canvas.width = 600; canvas.height = 200;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "rgba(0,0,0,0)";
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = color;
    ctx.font = `60px ${font}`;
    ctx.textBaseline = "middle";
    ctx.fillText(typed, 20, 100);
    return canvas.toDataURL("image/png");
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-semibold">Add Signature</h3>
          <button className="icon-btn" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="flex gap-2 mb-3">
          <button className={`tool-btn ${tab === "draw" ? "active" : ""}`} onClick={() => setTab("draw")}><Pen size={14} /> Draw</button>
          <button className={`tool-btn ${tab === "type" ? "active" : ""}`} onClick={() => setTab("type")}><TypeIcon size={14} /> Type</button>
          <button className={`tool-btn ${tab === "upload" ? "active" : ""}`} onClick={() => setTab("upload")}><Upload size={14} /> Upload</button>
          <div className="ml-auto flex items-center gap-2">
            <span className="text-xs text-slate-600">Color</span>
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-7 h-7 rounded border border-slate-300 cursor-pointer" />
          </div>
        </div>

        {tab === "draw" && (
          <div className="bg-white rounded border border-slate-200">
            <SignatureCanvas
              ref={sigRef}
              penColor={color}
              canvasProps={{ width: 560, height: 200, className: "rounded" }}
              backgroundColor="rgba(255,255,255,0)"
            />
            <div className="flex justify-end gap-2 p-2 bg-slate-50 rounded-b border-t border-slate-200">
              <button className="btn-secondary" onClick={() => sigRef.current?.clear()}><Trash2 size={14} /> Clear</button>
              <button className="btn" onClick={() => {
                const c = sigRef.current;
                if (!c || c.isEmpty()) return;
                const url = c.getTrimmedCanvas().toDataURL("image/png");
                finalize(url, true);
              }}><Save size={14} /> Save & Place</button>
            </div>
          </div>
        )}

        {tab === "type" && (
          <div>
            <input
              className="input w-full"
              placeholder="Type your name"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2 mt-2">
              {fonts.map((f) => (
                <button
                  key={f}
                  className={`p-3 rounded border bg-white text-left transition ${font === f ? "border-blue-500 ring-2 ring-blue-100" : "border-slate-200 hover:border-slate-300"}`}
                  onClick={() => setFont(f)}
                  style={{ fontFamily: f, color }}
                >
                  {typed || "Your Signature"}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <button className="btn" onClick={() => {
                const url = exportTyped();
                if (url) finalize(url, true);
              }}><Save size={14} /> Save & Place</button>
            </div>
          </div>
        )}

        {tab === "upload" && (
          <div>
            <input
              type="file"
              accept="image/png,image/jpeg"
              className="block w-full text-sm text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded file:border-0 file:bg-blue-600 file:text-white file:cursor-pointer hover:file:bg-blue-700"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => finalize(reader.result as string, true);
                reader.readAsDataURL(file);
              }}
            />
          </div>
        )}

        {saved.length > 0 && (
          <div className="mt-4">
            <div className="text-xs uppercase tracking-wide text-slate-500 mb-2">Saved signatures</div>
            <div className="grid grid-cols-3 gap-2">
              {saved.map((s) => (
                <div key={s.id} className="relative bg-white rounded border border-slate-200 p-1 cursor-pointer hover:border-blue-500 transition"
                     onClick={() => finalize(s.src, false)}>
                  <img src={s.src} alt="sig" className="max-h-16 mx-auto" />
                  <button
                    className="absolute -top-2 -right-2 bg-red-600 hover:bg-red-700 text-white rounded-full p-0.5"
                    onClick={(e) => { e.stopPropagation(); deleteSig(s.id); }}
                  ><X size={12} /></button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
