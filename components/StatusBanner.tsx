"use client";

import React from "react";
import { X, Info } from "lucide-react";

export default function StatusBanner({
  message, onCancel,
}: { message: string; onCancel: () => void }) {
  return (
    <div className="status-bar">
      <Info size={16} />
      <span className="text-sm">{message}</span>
      <button onClick={onCancel} title="Cancel" className="ml-1">
        <X size={16} />
      </button>
    </div>
  );
}
