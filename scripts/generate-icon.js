const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const SIZE = 256;
const PADDING = 24;

// Build SVG icon
// Design: bold checkmark with "time" prominently along the diagonal
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#2ecc71"/>
      <stop offset="100%" stop-color="#27ae60"/>
    </linearGradient>
  </defs>

  <!-- Rounded green background -->
  <rect x="0" y="0" width="${SIZE}" height="${SIZE}" rx="48" ry="48" fill="url(#bg)"/>

  <!-- Checkmark: bold and clear -->
  <path d="M 56 128 L 98 180 L 210 64"
        stroke="white" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"
        fill="none"/>

  <!-- "time" text - large, bold, along the diagonal -->
  <g font-family="'Segoe UI','Helvetica Neue',Arial,sans-serif"
     font-weight="800" font-size="42" fill="white" opacity="0.92"
     letter-spacing="2">
    <text transform="translate(100,178) rotate(-43)">time</text>
  </g>
</svg>`;

async function generate() {
  const outDir = path.join(__dirname, '..', 'src', 'assets');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  // Generate PNG
  const pngPath = path.join(outDir, 'icon.png');
  await sharp(Buffer.from(svg)).resize(SIZE, SIZE).png().toFile(pngPath);
  console.log('PNG:', pngPath);

  // Generate ICO (256x256 PNG embedded in ICO format)
  const pngBuffer = await sharp(Buffer.from(svg)).resize(SIZE, SIZE).png().toBuffer();
  const icoPath = path.join(outDir, 'icon.ico');
  writeIco(icoPath, pngBuffer);
  console.log('ICO:', icoPath);
}

function writeIco(filePath, pngBuffer) {
  // ICO header: 6 bytes
  // Directory entry: 16 bytes
  // Image data: pngBuffer
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);     // reserved
  header.writeUInt16LE(1, 2);     // type: 1 = ICO
  header.writeUInt16LE(1, 4);     // count: 1 image

  const entry = Buffer.alloc(16);
  entry[0] = 0;                   // width (0 = 256)
  entry[1] = 0;                   // height (0 = 256)
  entry[2] = 0;                   // color palette
  entry[3] = 0;                   // reserved
  entry.writeUInt16LE(1, 4);      // color planes
  entry.writeUInt16LE(32, 6);     // bits per pixel
  entry.writeUInt32LE(pngBuffer.length, 8);  // image size
  entry.writeUInt32LE(22, 12);    // offset (6 + 16 = 22)

  const ico = Buffer.concat([header, entry, pngBuffer]);
  fs.writeFileSync(filePath, ico);
  console.log('ICO size:', ico.length, 'bytes');
}

generate().catch(console.error);
