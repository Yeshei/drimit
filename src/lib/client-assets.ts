"use client";

function escapeXml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function buildCutawaySvgString(params: {
  sceneOrder: number;
  category: string;
  variantSeed: number;
  accentHex: string;
  secondaryHex: string;
  isMasterAnchor?: boolean;
}): string {
  const {
    sceneOrder,
    category,
    variantSeed,
    accentHex,
    secondaryHex,
    isMasterAnchor,
  } = params;

  const shiftX = ((variantSeed * 37) % 100) - 50;
  const shiftY = ((variantSeed * 29) % 80) - 40;
  const rotDeg = ((variantSeed * 13) % 12) - 6;

  let coreGeometry = "";
  if (category === "persenjataan_sejarah") {
    coreGeometry = `
      <g transform="translate(${540 + shiftX * 0.4}, ${860 + shiftY * 0.4}) rotate(${rotDeg * 0.5})">
        <rect x="-340" y="-170" width="680" height="230" rx="28" fill="#d9dee4" stroke="#18181b" stroke-width="5"/>
        <rect x="-305" y="-135" width="610" height="160" rx="18" fill="#1e242b" stroke="#18181b" stroke-width="4"/>
        <rect x="-290" y="-108" width="380" height="46" rx="10" fill="#8f9aa6" stroke="#18181b" stroke-width="4"/>
        <rect x="-290" y="-96" width="380" height="22" fill="#3a4450"/>
        <rect x="75" y="-110" width="110" height="50" rx="8" fill="${accentHex}" stroke="#18181b" stroke-width="4"/>
        <path d="M -270 -35 L -245 -52 L -220 -18 L -195 -52 L -170 -18 L -145 -52 L -120 -18 L -95 -52 L -70 -18 L -45 -35" fill="none" stroke="${secondaryHex}" stroke-width="7" stroke-linejoin="round"/>
        <rect x="195" y="-96" width="95" height="22" rx="6" fill="#ffd731" stroke="#18181b" stroke-width="3.5"/>
        <polygon points="182,-85 198,-95 198,-75" fill="#18181b"/>
        <polygon points="60,60 225,60 265,320 105,320" fill="#cfd6de" stroke="#18181b" stroke-width="5"/>
        <polygon points="95,88 195,88 228,292 130,292" fill="#2c3540" stroke="#18181b" stroke-width="4"/>
        <path d="M -20 60 C -40 130, 10 175, 48 160 L 65 88" fill="none" stroke="${accentHex}" stroke-width="14" stroke-linecap="round"/>
        <circle cx="48" cy="112" r="18" fill="#a1a1aa" stroke="#18181b" stroke-width="4"/>
      </g>
    `;
  } else if (category === "sipil" && sceneOrder % 2 === 0) {
    coreGeometry = `
      <g transform="translate(${540 + shiftX * 0.35}, ${900 + shiftY * 0.35})">
        <polygon points="-360,260 0,430 360,260 360,420 0,590 -360,420" fill="#71717a" stroke="#18181b" stroke-width="5"/>
        <polygon points="-360,260 0,90 360,260 0,430" fill="#a1a1aa" stroke="#18181b" stroke-width="5"/>
        <rect x="-150" y="210" width="38" height="230" rx="8" fill="#d4d4d8" stroke="#18181b" stroke-width="4"/>
        <rect x="-18" y="245" width="38" height="235" rx="8" fill="#d4d4d8" stroke="#18181b" stroke-width="4"/>
        <rect x="112" y="210" width="38" height="230" rx="8" fill="#d4d4d8" stroke="#18181b" stroke-width="4"/>
        <polygon points="-210,-360 0,-465 210,-360 210,210 0,315 -210,210" fill="#ececee" stroke="#18181b" stroke-width="5"/>
        <rect x="-155" y="-330" width="310" height="515" rx="14" fill="#27272a" stroke="#18181b" stroke-width="4"/>
        <rect x="-150" y="-210" width="300" height="18" fill="#a1a1aa" stroke="#18181b" stroke-width="3"/>
        <rect x="-150" y="-90" width="300" height="18" fill="#a1a1aa" stroke="#18181b" stroke-width="3"/>
        <rect x="-150" y="30" width="300" height="18" fill="#a1a1aa" stroke="#18181b" stroke-width="3"/>
        <rect x="-150" y="145" width="300" height="18" fill="#a1a1aa" stroke="#18181b" stroke-width="3"/>
        <line x1="-60" y1="-325" x2="0" y2="-165" stroke="${secondaryHex}" stroke-width="8"/>
        <line x1="60" y1="-325" x2="0" y2="-165" stroke="${secondaryHex}" stroke-width="8"/>
        <circle cx="0" cy="-148" r="68" fill="${accentHex}" stroke="#18181b" stroke-width="5"/>
        <circle cx="-18" cy="-168" r="18" fill="#ffffff" stroke="#18181b" stroke-width="3"/>
        <rect x="-130" y="-160" width="66" height="22" rx="6" fill="#d4d4d8" stroke="#18181b" stroke-width="3.5"/>
        <rect x="64" y="-160" width="66" height="22" rx="6" fill="#d4d4d8" stroke="#18181b" stroke-width="3.5"/>
      </g>
    `;
  } else {
    coreGeometry = `
      <g transform="translate(${540 + shiftX * 0.35}, ${890 + shiftY * 0.35}) rotate(${rotDeg * 0.35})">
        <polygon points="-380,-360 380,-360 380,-280 -380,-280" fill="#52525b" stroke="#18181b" stroke-width="5"/>
        <rect x="-240" y="-445" width="125" height="85" rx="10" fill="#ffffff" stroke="#18181b" stroke-width="4"/>
        <rect x="95" y="-490" width="150" height="130" rx="10" fill="#ececee" stroke="#18181b" stroke-width="4"/>
        <rect x="-380" y="-280" width="760" height="165" fill="#a1a1aa" stroke="#18181b" stroke-width="4"/>
        <rect x="-380" y="-115" width="760" height="450" fill="#71717a" stroke="#18181b" stroke-width="5"/>
        <rect x="-340" y="-20" width="680" height="260" rx="130" fill="#18181b" stroke="#09090b" stroke-width="6"/>
        <rect x="-310" y="4" width="100" height="212" rx="16" fill="#d4d4d8" stroke="#18181b" stroke-width="4"/>
        <rect x="-195" y="4" width="100" height="212" rx="16" fill="#ececee" stroke="#18181b" stroke-width="4"/>
        <rect x="-92" y="34" width="145" height="28" rx="8" fill="${secondaryHex}" stroke="#18181b" stroke-width="4"/>
        <rect x="-92" y="158" width="145" height="28" rx="8" fill="${secondaryHex}" stroke="#18181b" stroke-width="4"/>
        <rect x="-270" y="88" width="380" height="44" rx="12" fill="#e4e4e7" stroke="#18181b" stroke-width="4"/>
        <path d="M -250 110 L -220 92 L -190 128 L -160 92 L -130 128 L -100 92 L -70 128 L -40 92 L -10 128 L 20 92 L 50 128 L 80 110" fill="none" stroke="#18181b" stroke-width="4"/>
        <ellipse cx="220" cy="110" rx="88" ry="118" fill="${accentHex}" stroke="#18181b" stroke-width="6"/>
        <ellipse cx="220" cy="110" rx="54" ry="74" fill="#fafafa" stroke="#18181b" stroke-width="4"/>
        <circle cx="220" cy="110" r="22" fill="#09090b"/>
        <rect x="208" y="8" width="24" height="32" rx="6" fill="#ffffff" stroke="#18181b" stroke-width="3.5"/>
        <rect x="208" y="180" width="24" height="32" rx="6" fill="#ffffff" stroke="#18181b" stroke-width="3.5"/>
        <rect x="144" y="96" width="28" height="28" rx="6" fill="#ffffff" stroke="#18181b" stroke-width="3.5"/>
        <rect x="268" y="96" width="28" height="28" rx="6" fill="#ffffff" stroke="#18181b" stroke-width="3.5"/>
      </g>
    `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">
  <rect width="1080" height="1920" fill="${isMasterAnchor ? "#f4f4f5" : "#fafafa"}"/>
  <ellipse cx="540" cy="1360" rx="400" ry="72" fill="#e4e4e7"/>
  ${coreGeometry}
  <path d="M 70 210 L 115 210 M 70 210 L 70 255" stroke="#52525b" stroke-width="4" fill="none"/>
  <path d="M 1010 210 L 965 210 M 1010 210 L 1010 255" stroke="#52525b" stroke-width="4" fill="none"/>
  <path d="M 70 1480 L 115 1480 M 70 1480 L 70 1435" stroke="#52525b" stroke-width="4" fill="none"/>
  <path d="M 1010 1480 L 965 1480 M 1010 1480 L 1010 1435" stroke="#52525b" stroke-width="4" fill="none"/>
</svg>`;
}

export function buildCutawayDataUri(params: {
  sceneOrder: number;
  category: string;
  variantSeed: number;
  accentHex?: string;
  secondaryHex?: string;
  isMasterAnchor?: boolean;
}): string {
  const svg = buildCutawaySvgString({
    sceneOrder: params.sceneOrder,
    category: params.category,
    variantSeed: params.variantSeed,
    accentHex: params.accentHex || "#ff5a00",
    secondaryHex: params.secondaryHex || "#52525b",
    isMasterAnchor: params.isMasterAnchor,
  });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function buildCoverDataUri(params: {
  headline: string;
  categoryLabel: string;
}): string {
  const safeHeadline = escapeXml(params.headline).slice(0, 64);
  const safeCat = escapeXml(params.categoryLabel.toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">
  <rect width="1080" height="1920" fill="#f4f4f5"/>
  <rect x="64" y="210" width="952" height="1220" rx="48" fill="#ffffff" stroke="#d4d4d8" stroke-width="4"/>
  <rect x="110" y="265" width="340" height="64" rx="20" fill="#ff5a00"/>
  <text x="280" y="308" font-family="sans-serif" font-size="26" font-weight="700" text-anchor="middle" fill="#09090b">${safeCat}</text>
  <rect x="110" y="380" width="860" height="660" rx="32" fill="#18181b"/>
  <circle cx="540" cy="710" r="200" fill="#3f3f46" stroke="#71717a" stroke-width="6"/>
  <circle cx="540" cy="710" r="110" fill="#ff5a00"/>
  <circle cx="540" cy="710" r="38" fill="#09090b"/>
  <foreignObject x="110" y="1090" width="860" height="290">
    <div xmlns="http://www.w3.org/1999/xhtml" style="font-family: sans-serif; font-size: 62px; font-weight: 700; line-height: 1.12; color: #09090b;">
      ${safeHeadline}
    </div>
  </foreignObject>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function buildMockWavDataUrl(durationSec: number): string {
  const sampleRate = 8000;
  const clampedSec = Math.max(4, Math.min(durationSec, 60));
  const numSamples = Math.floor(sampleRate * clampedSec);
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatPos = t % 6.0;
    let sample = 0;
    if (beatPos < 0.08) {
      const env = Math.sin((beatPos / 0.08) * Math.PI);
      sample = Math.sin(2 * Math.PI * 330 * t) * env * 0.1;
    }
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }

  const blob = new Blob([buffer], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}

export function downloadDataFile(
  filename: string,
  content: string,
  mimeType: string
) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
