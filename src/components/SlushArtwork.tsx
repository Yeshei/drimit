"use client";

import React from "react";

/**
 * Signature Slush Electric Blue (#4da2ff) 3D tubular ribbon SVG.
 * Uses flat solid color fills + crisp 1px carbon outlines (zero CSS gradients)
 * matching DESIGN_(2).md inflatable sticker aesthetic.
 */
export function SlushRibbon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 520 140"
      width="520"
      height="140"
      aria-hidden="true"
      className={className}
    >
      {/* Back fold shadow band (solid darker blue, no gradient) */}
      <path
        d="M 18 96 C 92 14, 185 18, 255 72 C 325 126, 418 118, 502 32"
        fill="none"
        stroke="#000000"
        strokeWidth="36"
        strokeLinecap="round"
      />
      <path
        d="M 18 96 C 92 14, 185 18, 255 72 C 325 126, 418 118, 502 32"
        fill="none"
        stroke="#4da2ff"
        strokeWidth="32"
        strokeLinecap="round"
      />
      {/* Highlight tube seam for inflatable 3D cue */}
      <path
        d="M 28 86 C 98 14, 182 18, 250 66 C 320 116, 412 108, 492 26"
        fill="none"
        stroke="#dceeff"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray="18 14"
      />
    </svg>
  );
}

/**
 * Hand-cut rotated decorative sticker badges from DESIGN_(2).md palette.
 */
export function CutawayCubeSticker({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width="64"
      height="64"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill="#ffd731"
        stroke="#000000"
        strokeWidth="2"
      />
      <polygon
        points="32,12 50,22 50,42 32,52 14,42 14,22"
        fill="#ffffff"
        stroke="#000000"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <polygon
        points="32,12 50,22 32,32 14,22"
        fill="#4da2ff"
        stroke="#000000"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <polygon
        points="32,32 50,22 50,42 32,52"
        fill="#fb4903"
        stroke="#000000"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="32" r="5" fill="#000000" />
    </svg>
  );
}

export function CheckStampSticker({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      width="40"
      height="40"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="1.5"
        y="1.5"
        width="37"
        height="37"
        rx="12"
        fill="#55db9c"
        stroke="#000000"
        strokeWidth="2"
      />
      <path
        d="M 11 20.5 L 17.5 27 L 29 13.5"
        fill="none"
        stroke="#000000"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconPlay({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="currentColor">
      <polygon points="4,2 14,8 4,14" />
    </svg>
  );
}

export function IconPause({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="currentColor">
      <rect x="3" y="2.5" width="3.5" height="11" rx="1" />
      <rect x="9.5" y="2.5" width="3.5" height="11" rx="1" />
    </svg>
  );
}

export function IconClose({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    >
      <line x1="3" y1="3" x2="13" y2="13" />
      <line x1="13" y1="3" x2="3" y2="13" />
    </svg>
  );
}

export function IconRefresh({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" />
      <polyline points="13.5 2.5 13.5 6 10 6" />
    </svg>
  );
}

export function IconCopy({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <rect x="5" y="5" width="9" height="9" rx="2" />
      <path d="M11 5V3a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h2" />
    </svg>
  );
}

export function IconDownload({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <line x1="8" y1="2.5" x2="8" y2="10.5" />
      <polyline points="4.5 7.5 8 11 11.5 7.5" />
      <line x1="2.5" y1="13.5" x2="13.5" y2="13.5" />
    </svg>
  );
}

export function IconPin({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="8" cy="6.5" r="3" />
      <path d="M8 9.5V14.5" />
    </svg>
  );
}

export function IconShield({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    >
      <path d="M8 1.5L13.5 3.5V8C13.5 11.3 11.1 13.8 8 14.8C4.9 13.8 2.5 11.3 2.5 8V3.5L8 1.5Z" />
      <polyline points="5.6 8 7.3 9.7 10.7 6.3" />
    </svg>
  );
}
