import fs from "node:fs";
import path from "node:path";

const STORAGE_ROOT = path.join(process.cwd(), "storage");

function ensureDir(dirPath: string) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export interface StorageAdapter {
  saveFile(storageKey: string, data: Buffer | string): string;
  readFile(storageKey: string): Buffer | null;
  exists(storageKey: string): boolean;
  deleteFile(storageKey: string): boolean;
  getPublicUrl(storageKey: string): string;
}

function resolveSafePath(storageKey: string): string {
  const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, "");
  const target = path.join(STORAGE_ROOT, normalized);
  if (!target.startsWith(STORAGE_ROOT)) {
    throw new Error("Invalid storage key path");
  }
  return target;
}

export const localStorageAdapter: StorageAdapter = {
  saveFile(storageKey: string, data: Buffer | string): string {
    const absPath = resolveSafePath(storageKey);
    ensureDir(path.dirname(absPath));
    fs.writeFileSync(absPath, data);
    return storageKey;
  },

  readFile(storageKey: string): Buffer | null {
    const absPath = resolveSafePath(storageKey);
    if (!fs.existsSync(absPath)) return null;
    return fs.readFileSync(absPath);
  },

  exists(storageKey: string): boolean {
    const absPath = resolveSafePath(storageKey);
    return fs.existsSync(absPath);
  },

  deleteFile(storageKey: string): boolean {
    const absPath = resolveSafePath(storageKey);
    if (!fs.existsSync(absPath)) return false;
    fs.unlinkSync(absPath);
    return true;
  },

  getPublicUrl(storageKey: string): string {
    return `/api/assets/${storageKey
      .split("/")
      .map((s) => encodeURIComponent(s))
      .join("/")}`;
  },
};

function escapeXml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/**
 * Generates an architectural 3D isometric cutaway SVG (1080x1920)
 * tailored to the topic & scene for Mock / Dry-Run mode.
 * Contains zero embedded Indonesian labels so Remotion callouts own all text.
 */
export function generateCutawayMockSvg(params: {
  sceneOrder: number;
  category: string;
  variantSeed: number;
  accentHex: string;
  secondaryHex: string;
  isMasterAnchor?: boolean;
}): string {
  const { sceneOrder, category, variantSeed, accentHex, secondaryHex, isMasterAnchor } =
    params;

  const shiftX = ((variantSeed * 37) % 120) - 60;
  const shiftY = ((variantSeed * 29) % 100) - 50;
  const rotDeg = ((variantSeed * 13) % 16) - 8;

  // Distinct mechanical cutaway geometry depending on topic category
  let coreGeometry = "";
  if (category === "persenjataan_sejarah") {
    // Clean educational mechanical cutaway schematic of slide, barrel, chamber, spring, trigger link
    coreGeometry = `
      <g transform="translate(${540 + shiftX * 0.4}, ${860 + shiftY * 0.4}) rotate(${rotDeg * 0.5})">
        <!-- Outer cutaway receiver housing -->
        <rect x="-340" y="-170" width="680" height="230" rx="28" fill="#d9dee4" stroke="#000000" stroke-width="5"/>
        <!-- Cutaway interior cavity -->
        <rect x="-305" y="-135" width="610" height="160" rx="18" fill="#1e242b" stroke="#000000" stroke-width="4"/>
        <!-- Barrel cylinder cross-section -->
        <rect x="-290" y="-108" width="380" height="46" rx="10" fill="#8f9aa6" stroke="#000000" stroke-width="4"/>
        <rect x="-290" y="-96" width="380" height="22" fill="#3a4450"/>
        <!-- Chamber highlight -->
        <rect x="75" y="-110" width="110" height="50" rx="8" fill="${accentHex}" stroke="#000000" stroke-width="4"/>
        <!-- Recoil spring coil -->
        <path d="M -270 -35 L -245 -52 L -220 -18 L -195 -52 L -170 -18 L -145 -52 L -120 -18 L -95 -52 L -70 -18 L -45 -35" fill="none" stroke="${secondaryHex}" stroke-width="7" stroke-linejoin="round"/>
        <!-- Firing pin assembly -->
        <rect x="195" y="-96" width="95" height="22" rx="6" fill="#ffd731" stroke="#000000" stroke-width="3.5"/>
        <polygon points="182,-85 198,-95 198,-75" fill="#000000"/>
        <!-- Grip & magazine cutaway -->
        <polygon points="60,60 225,60 265,320 105,320" fill="#cfd6de" stroke="#000000" stroke-width="5"/>
        <polygon points="95,88 195,88 228,292 130,292" fill="#2c3540" stroke="#000000" stroke-width="4"/>
        <!-- Trigger linkage -->
        <path d="M -20 60 C -40 130, 10 175, 48 160 L 65 88" fill="none" stroke="${accentHex}" stroke-width="14" stroke-linecap="round"/>
        <circle cx="48" cy="112" r="18" fill="#55db9c" stroke="#000000" stroke-width="4"/>
      </g>
    `;
  } else if (category === "sipil" && sceneOrder % 2 === 0) {
    // High-rise building structural cutaway + Tuned Mass Damper / Foundation piles
    coreGeometry = `
      <g transform="translate(${540 + shiftX * 0.35}, ${900 + shiftY * 0.35})">
        <!-- Soil / bedrock cutaway block -->
        <polygon points="-360,260 0,430 360,260 360,420 0,590 -360,420" fill="#7c6d5c" stroke="#000000" stroke-width="5"/>
        <polygon points="-360,260 0,90 360,260 0,430" fill="#9c8c79" stroke="#000000" stroke-width="5"/>
        <!-- Deep concrete piles -->
        <rect x="-150" y="210" width="38" height="230" rx="8" fill="#cbd2d9" stroke="#000000" stroke-width="4"/>
        <rect x="-18" y="245" width="38" height="235" rx="8" fill="#cbd2d9" stroke="#000000" stroke-width="4"/>
        <rect x="112" y="210" width="38" height="230" rx="8" fill="#cbd2d9" stroke="#000000" stroke-width="4"/>
        <!-- Isometric Tower Outer Shell (cutaway open front) -->
        <polygon points="-210,-360 0,-465 210,-360 210,210 0,315 -210,210" fill="#e5ebf1" stroke="#000000" stroke-width="5"/>
        <!-- Inner structural steel core -->
        <rect x="-155" y="-330" width="310" height="515" rx="14" fill="#252e38" stroke="#000000" stroke-width="4"/>
        <!-- Floor slabs -->
        <rect x="-150" y="-210" width="300" height="18" fill="#a7b4c2" stroke="#000000" stroke-width="3"/>
        <rect x="-150" y="-90" width="300" height="18" fill="#a7b4c2" stroke="#000000" stroke-width="3"/>
        <rect x="-150" y="30" width="300" height="18" fill="#a7b4c2" stroke="#000000" stroke-width="3"/>
        <rect x="-150" y="145" width="300" height="18" fill="#a7b4c2" stroke="#000000" stroke-width="3"/>
        <!-- Tuned Mass Damper Pendulum Sphere -->
        <line x1="-60" y1="-325" x2="0" y2="-165" stroke="${secondaryHex}" stroke-width="8"/>
        <line x1="60" y1="-325" x2="0" y2="-165" stroke="${secondaryHex}" stroke-width="8"/>
        <circle cx="0" cy="-148" r="68" fill="${accentHex}" stroke="#000000" stroke-width="5"/>
        <circle cx="-18" cy="-168" r="18" fill="#ffd731" stroke="#000000" stroke-width="3"/>
        <!-- Hydraulic shock pistons -->
        <rect x="-130" y="-160" width="66" height="22" rx="6" fill="#55db9c" stroke="#000000" stroke-width="3.5"/>
        <rect x="64" y="-160" width="66" height="22" rx="6" fill="#55db9c" stroke="#000000" stroke-width="3.5"/>
      </g>
    `;
  } else {
    // Tunnel Boring Machine (TBM) & Underground Sewer/Tunnel Cutaway
    coreGeometry = `
      <g transform="translate(${540 + shiftX * 0.35}, ${890 + shiftY * 0.35}) rotate(${rotDeg * 0.35})">
        <!-- Top City Road Cross-Section -->
        <polygon points="-380,-360 380,-360 380,-280 -380,-280" fill="#525b66" stroke="#000000" stroke-width="5"/>
        <rect x="-240" y="-445" width="125" height="85" rx="10" fill="#ffffff" stroke="#000000" stroke-width="4"/>
        <rect x="95" y="-490" width="150" height="130" rx="10" fill="#e9ccff" stroke="#000000" stroke-width="4"/>
        <!-- Earth & Rock Strata Cutaway -->
        <rect x="-380" y="-280" width="760" height="165" fill="#b49a7c" stroke="#000000" stroke-width="4"/>
        <rect x="-380" y="-115" width="760" height="450" fill="#756556" stroke="#000000" stroke-width="5"/>
        <!-- Excavated Tunnel Tube (Concrete Lining Rings) -->
        <rect x="-340" y="-20" width="680" height="260" rx="130" fill="#232a32" stroke="#000000" stroke-width="6"/>
        <!-- Precast concrete ring segments -->
        <rect x="-310" y="4" width="100" height="212" rx="16" fill="#cfd6de" stroke="#000000" stroke-width="4"/>
        <rect x="-195" y="4" width="100" height="212" rx="16" fill="#dce3eb" stroke="#000000" stroke-width="4"/>
        <!-- Hydraulic thrust jacks -->
        <rect x="-92" y="34" width="145" height="28" rx="8" fill="${secondaryHex}" stroke="#000000" stroke-width="4"/>
        <rect x="-92" y="158" width="145" height="28" rx="8" fill="${secondaryHex}" stroke="#000000" stroke-width="4"/>
        <!-- Screw conveyor (moving excavated soil) -->
        <rect x="-270" y="88" width="380" height="44" rx="12" fill="#55db9c" stroke="#000000" stroke-width="4"/>
        <path d="M -250 110 L -220 92 L -190 128 L -160 92 L -130 128 L -100 92 L -70 128 L -40 92 L -10 128 L 20 92 L 50 128 L 80 110" fill="none" stroke="#000000" stroke-width="4"/>
        <!-- TBM Rotating Cutterhead Shield -->
        <ellipse cx="220" cy="110" rx="88" ry="118" fill="${accentHex}" stroke="#000000" stroke-width="6"/>
        <ellipse cx="220" cy="110" rx="54" ry="74" fill="#ffd731" stroke="#000000" stroke-width="4"/>
        <circle cx="220" cy="110" r="22" fill="#000000"/>
        <!-- Disc cutters -->
        <rect x="208" y="8" width="24" height="32" rx="6" fill="#ffffff" stroke="#000000" stroke-width="3.5"/>
        <rect x="208" y="180" width="24" height="32" rx="6" fill="#ffffff" stroke="#000000" stroke-width="3.5"/>
        <rect x="144" y="96" width="28" height="28" rx="6" fill="#ffffff" stroke="#000000" stroke-width="3.5"/>
        <rect x="268" y="96" width="28" height="28" rx="6" fill="#ffffff" stroke="#000000" stroke-width="3.5"/>
      </g>
    `;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">
  <rect width="1080" height="1920" fill="${isMasterAnchor ? "#dceeff" : "#eef3f8"}"/>
  <!-- Clean studio pedestal backdrop -->
  <ellipse cx="540" cy="1360" rx="400" ry="72" fill="#cfd9e3"/>
  <!-- Cutaway Section Geometry -->
  ${coreGeometry}
  <!-- Subtle technical corner registration ticks -->
  <path d="M 70 210 L 115 210 M 70 210 L 70 255" stroke="#000000" stroke-width="4" fill="none"/>
  <path d="M 1010 210 L 965 210 M 1010 210 L 1010 255" stroke="#000000" stroke-width="4" fill="none"/>
  <path d="M 70 1480 L 115 1480 M 70 1480 L 70 1435" stroke="#000000" stroke-width="4" fill="none"/>
  <path d="M 1010 1480 L 965 1480 M 1010 1480 L 1010 1435" stroke="#000000" stroke-width="4" fill="none"/>
</svg>`;
}

/**
 * Generates a valid PCM WAV audio buffer with subtle documentary pulse cues
 * so browser <audio> playback works in Mock / Dry-Run mode.
 */
export function generateMockWavBuffer(durationSec: number): Buffer {
  const sampleRate = 22050;
  const numChannels = 1;
  const bitsPerSample = 16;
  const clampedSec = Math.max(2, Math.min(durationSec, 65));
  const numSamples = Math.floor(sampleRate * clampedSec);
  const dataSize = numSamples * numChannels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  // Soft documentary beat marker every 6 seconds so audio player visibly/audibly progresses
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatPos = t % 6.0;
    let sample = 0;
    if (beatPos < 0.09) {
      const env = Math.sin((beatPos / 0.09) * Math.PI);
      sample = Math.sin(2 * Math.PI * 330 * t) * env * 0.12;
    }
    const intSample = Math.max(-32768, Math.min(32767, Math.round(sample * 32767)));
    buffer.writeInt16LE(intSample, 44 + i * 2);
  }

  return buffer;
}

/**
 * Generates a crisp 9:16 Cover Poster SVG for Export Pack
 */
export function generateCoverSvg(params: {
  headline: string;
  categoryLabel: string;
  accentHex: string;
}): string {
  const safeHeadline = escapeXml(params.headline.toUpperCase()).slice(0, 68);
  const safeCat = escapeXml(params.categoryLabel.toUpperCase());
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">
  <rect width="1080" height="1920" fill="#dceeff"/>
  <rect x="64" y="210" width="952" height="1220" rx="40" fill="#ffffff" stroke="#000000" stroke-width="6"/>
  <rect x="110" y="265" width="380" height="68" rx="34" fill="${params.accentHex}" stroke="#000000" stroke-width="4"/>
  <text x="300" y="311" font-family="Inter, sans-serif" font-size="28" font-weight="700" text-anchor="middle" fill="#000000">${safeCat}</text>
  <rect x="110" y="380" width="860" height="680" rx="28" fill="#1e242b" stroke="#000000" stroke-width="5"/>
  <circle cx="540" cy="720" r="210" fill="#4da2ff" stroke="#000000" stroke-width="6"/>
  <circle cx="540" cy="720" r="115" fill="#ffd731" stroke="#000000" stroke-width="5"/>
  <circle cx="540" cy="720" r="42" fill="#000000"/>
  <foreignObject x="110" y="1100" width="860" height="290">
    <div xmlns="http://www.w3.org/1999/xhtml" style="font-family: Antonio, Impact, sans-serif; font-size: 74px; font-weight: 700; line-height: 0.92; color: #000000; text-transform: uppercase;">
      ${safeHeadline}
    </div>
  </foreignObject>
</svg>`;
}
