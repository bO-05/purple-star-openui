// PNG share card, drawn client-side on canvas. No dependency, no server.
// Almanac register: warm paper, ink hairlines, one vermillion seal.
// Facts come from the Lang already on screen, never recomputed or invented.
export interface ShareCardData {
  name: string;
  bureau: string;
  lifeStar: string;
  evidence: string;
  verdict: string;
  url: string;
}

export const SHARE_URL = "purple-star-openui.vercel.app";

// Pull the JSON string arguments out of one Lang component call.
function argsOf(lang: string, component: string): string[] {
  const at = lang.indexOf(`${component}(`);
  if (at < 0) return [];
  const rest = lang.slice(at + component.length + 1);
  const out: string[] = [];
  const re = /"((?:[^"\\]|\\.)*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rest)) !== null && out.length < 6) {
    try { out.push(JSON.parse(`"${m[1]}"`) as string); } catch { out.push(m[1]); }
    // Stop at the closing paren of this call when it precedes the next string.
    const close = rest.indexOf(")", re.lastIndex);
    const nextQuote = rest.indexOf('"', re.lastIndex);
    if (close >= 0 && (nextQuote < 0 || close < nextQuote)) break;
  }
  return out;
}

export function extractShareCard(lang: string): ShareCardData {
  const centre = argsOf(lang, "CentreCell");
  const screen = argsOf(lang, "Screen");
  const verdictCard = argsOf(lang, "VerdictCard");
  // Life Palace evidence line carries the major stars with brightness.
  const lifeEvidence = [...lang.matchAll(/EvidenceLine\("((?:[^"\\]|\\.)*)"\)/g)]
    .map((m) => { try { return JSON.parse(`"${m[1]}"`) as string; } catch { return m[1]; } })
    .find((line) => line.startsWith("Life Palace")) ?? "";
  const starPart = lifeEvidence.split(":").slice(1).join(":").trim().replace(/\.$/, "");
  const firstText = argsOf(lang, "TextBlock")[0] ?? "";
  return {
    name: centre[0] || "Your chart",
    bureau: centre[2] || "",
    lifeStar: starPart || screen[1] || "Life Palace open in the free chart",
    evidence: lifeEvidence,
    verdict: verdictCard[1] || firstText || screen[1] || "Zi Wei Dou Shu, answered as screens.",
    url: SHARE_URL,
  };
}

export function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if (line && line.length + 1 + word.length > maxChars) { lines.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

const PAPER = "#f3eee3";
const INK = "#1a1712";
const INK2 = "#6b6257";
const SEAL = "#a63a2a";
const SEAL_INK = "#fdf8ee";

export function drawShareCard(canvas: HTMLCanvasElement, data: ShareCardData): void {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);
  // Double register rule.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, W - 96, H - 96);
  ctx.lineWidth = 1;
  ctx.strokeRect(64, 64, W - 128, H - 128);

  // Vermillion seal, vertical, top right.
  ctx.fillStyle = SEAL;
  ctx.fillRect(W - 196, 108, 88, 176);
  ctx.fillStyle = SEAL_INK;
  ctx.font = "56px 'Noto Serif SC', 'Songti SC', serif";
  ctx.textAlign = "center";
  ctx.fillText("紫", W - 152, 182);
  ctx.fillText("微", W - 152, 252);

  ctx.textAlign = "left";
  ctx.fillStyle = INK2;
  ctx.font = "26px 'IBM Plex Mono', monospace";
  ctx.fillText("PURPLE STAR ASTROLOGY · ZI WEI DOU SHU", 108, 150);

  ctx.fillStyle = INK;
  ctx.font = "600 64px 'IBM Plex Serif', Georgia, serif";
  for (const [i, line] of wrapText(data.name, 22).slice(0, 2).entries()) {
    ctx.fillText(line, 108, 236 + i * 74);
  }
  if (data.bureau) {
    ctx.fillStyle = INK2;
    ctx.font = "30px 'IBM Plex Mono', monospace";
    ctx.fillText(data.bureau, 108, 396);
  }

  // Hairline, then Life Palace star as the headline fact.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(108, 452); ctx.lineTo(W - 108, 452); ctx.stroke();
  ctx.fillStyle = SEAL;
  ctx.font = "26px 'IBM Plex Mono', monospace";
  ctx.fillText("LIFE PALACE 命宮", 108, 512);
  ctx.fillStyle = INK;
  ctx.font = "600 54px 'IBM Plex Serif', Georgia, serif";
  wrapText(data.lifeStar, 30).slice(0, 3).forEach((line, i) => ctx.fillText(line, 108, 588 + i * 66));

  // Verdict.
  ctx.fillStyle = INK;
  ctx.font = "40px 'IBM Plex Serif', Georgia, serif";
  wrapText(data.verdict, 42).slice(0, 7).forEach((line, i) => ctx.fillText(line, 108, 842 + i * 56));

  // Footer: evidence, url, disclaimer.
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(108, H - 236); ctx.lineTo(W - 108, H - 236); ctx.stroke();
  ctx.fillStyle = INK2;
  ctx.font = "24px 'IBM Plex Mono', monospace";
  if (data.evidence) {
    wrapText(data.evidence, 58).slice(0, 2).forEach((line, i) => ctx.fillText(line, 108, H - 186 + i * 34));
  }
  ctx.fillStyle = SEAL;
  ctx.font = "600 32px 'IBM Plex Mono', monospace";
  ctx.fillText(data.url, 108, H - 104);
  ctx.fillStyle = INK2;
  ctx.font = "22px 'IBM Plex Sans', sans-serif";
  ctx.fillText("Traditional reading for reflection and entertainment.", 108, H - 66);
}

export async function shareCardPng(lang: string): Promise<"shared" | "downloaded"> {
  const data = extractShareCard(lang);
  // Canvas draws with fallback fonts (or nothing legible) if webfonts have
  // not loaded yet; that read as a blank PNG. Wait for fonts first.
  try { await document.fonts.ready; } catch { /* draw anyway */ }
  const canvas = document.createElement("canvas");
  drawShareCard(canvas, data);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Card export failed in this browser.");
  const file = new File([blob], "purple-star-card.png", { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: "Purple Star Astrology", text: `My Life Palace: ${data.lifeStar}. ${data.url}` });
    return "shared";
  }
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = "purple-star-card.png";
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 4000);
  return "downloaded";
}
