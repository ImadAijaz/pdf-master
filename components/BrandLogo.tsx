"use client";

import React from "react";

/**
 * Wellness & Care Group of Texas brand mark, extracted from the source PDF.
 *  - variant="mark" → just the square cross + Texas mark (good for small slots)
 *  - variant="full" → the full horizontal lockup with text
 */
export default function BrandLogo({
  size = 36,
  variant = "mark",
  className = "",
}: {
  size?: number;
  variant?: "mark" | "full";
  className?: string;
}) {
  if (variant === "full") {
    return (
      <img
        src="/brand-logo.png"
        alt="Wellness & Care Group of Texas"
        className={className}
        style={{ height: size, width: "auto", display: "block" }}
        draggable={false}
      />
    );
  }
  // Show just the leftmost square portion of the wide PNG (the mark).
  // The PNG is roughly 2.83:1; at height = size, the leftmost size×size area
  // contains exactly the cross + Texas mark.
  return (
    <div
      className={className}
      style={{ width: size, height: size, overflow: "hidden", display: "block" }}
    >
      <img
        src="/brand-logo.png"
        alt="Wellness & Care Group of Texas"
        draggable={false}
        style={{ height: size, width: "auto", display: "block" }}
      />
    </div>
  );
}
