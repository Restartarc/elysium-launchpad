// Generates PWA icons, the Apple touch icon and the social card from the Par mark.
//   node scripts/icons.mjs
import sharp from "sharp";

const mark = (bars = 1, bg = true) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb07a"/><stop offset="1" stop-color="#ff6a1a"/></linearGradient>
    <radialGradient id="g" cx="50%" cy="38%" r="60%"><stop offset="0" stop-color="#2a160b"/><stop offset="1" stop-color="#050506"/></radialGradient>
  </defs>
  ${bg ? '<rect width="512" height="512" fill="url(#g)"/>' : ""}
  <g transform="translate(256 256) scale(${bars}) translate(-256 -256)">
    <rect x="128" y="182" width="256" height="64" rx="32" fill="url(#l)"/>
    <rect x="128" y="276" width="256" height="64" rx="32" fill="#eef0f3"/>
  </g>
</svg>`;

const out = "public/";
await sharp(Buffer.from(mark(1))).resize(192).png().toFile(out + "pwa-192.png");
await sharp(Buffer.from(mark(1))).resize(512).png().toFile(out + "pwa-512.png");
await sharp(Buffer.from(mark(0.72))).resize(512).png().toFile(out + "pwa-maskable-512.png"); // safe zone for maskable
await sharp(Buffer.from(mark(0.86))).resize(180).png().toFile(out + "apple-touch-icon.png");

const og = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb07a"/><stop offset="1" stop-color="#ff6a1a"/></linearGradient>
    <radialGradient id="glow" cx="50%" cy="100%" r="70%"><stop offset="0" stop-color="#ff6a1a" stop-opacity=".35"/><stop offset="1" stop-color="#050506" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1200" height="630" fill="#050506"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect x="80" y="470" width="1040" height="1.5" fill="#ff6a1a" opacity=".8"/>
  <rect x="80" y="96" width="120" height="30" rx="15" fill="url(#l)"/>
  <rect x="80" y="142" width="120" height="30" rx="15" fill="#eef0f3"/>
  <text x="80" y="300" font-family="Helvetica Neue, Arial, sans-serif" font-size="92" fill="#eef0f3" letter-spacing="-3">Every buyer pays par.</text>
  <text x="80" y="390" font-family="Helvetica Neue, Arial, sans-serif" font-size="40" fill="#8f9399">Fair launches on Elysium.</text>
</svg>`;
await sharp(Buffer.from(og)).png().toFile(out + "og.png");
console.log("icons written");
