const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const SIZE = 256;

// Cute cat-ear clock glyph for Windows system tray (legible at 16x16 and 32x32)
function trayCatSvg(earStroke, faceFill, handColor) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    <path d="M 6 13 L 7 4 L 13 8.5 A 11 10 0 0 1 19 8.5 L 25 4 L 26 13 A 10.5 10.5 0 1 1 6 13 Z"
          fill="${faceFill}" stroke="${earStroke}" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M 16 12.5 L 16 18 L 20.5 20" fill="none" stroke="${handColor}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

// Monochrome white cat-ear clock glyph for Android status bar notification
function statCatSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
    <path d="M 18 39 L 21 12 L 39 25.5 A 33 30 0 0 1 57 25.5 L 75 12 L 78 39 A 31.5 31.5 0 1 1 18 39 Z"
          fill="none" stroke="#ffffff" stroke-width="8" stroke-linejoin="round"/>
    <path d="M 48 38 L 48 54 L 61 61" fill="none" stroke="#ffffff" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

function squircleMaskSvg(size, radius) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <rect x="0" y="0" width="${size}" height="${size}" rx="${radius}" ry="${radius}" fill="#ffffff"/>
    </svg>`,
  );
}

function circleMaskSvg(size) {
  const half = size / 2;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <circle cx="${half}" cy="${half}" r="${half}" fill="#ffffff"/>
    </svg>`,
  );
}

function softEdgeFeatherMask(width, height, sideFeatherPx, topFeatherPx) {
  // Fade left, right, and top edges smoothly while keeping bottom solid
  const sidePct = ((sideFeatherPx / width) * 100).toFixed(2);
  const topPct = ((topFeatherPx / height) * 100).toFixed(2);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
      <defs>
        <linearGradient id="fadeX" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#000000" stop-opacity="0"/>
          <stop offset="${sidePct}%" stop-color="#ffffff" stop-opacity="1"/>
          <stop offset="${(100 - Number(sidePct)).toFixed(2)}%" stop-color="#ffffff" stop-opacity="1"/>
          <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="fadeTop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#000000" stop-opacity="0"/>
          <stop offset="${topPct}%" stop-color="#ffffff" stop-opacity="1"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="1"/>
        </linearGradient>
        <mask id="topMask">
          <rect x="0" y="0" width="${width}" height="${height}" fill="url(#fadeTop)"/>
        </mask>
      </defs>
      <rect x="0" y="0" width="${width}" height="${height}" fill="url(#fadeX)" mask="url(#topMask)"/>
    </svg>`,
  );
}

function writeMultiIco(filePath, pngEntries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngEntries.length, 4);

  const dirEntries = [];
  let offset = 6 + 16 * pngEntries.length;

  for (const { size, buffer } of pngEntries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += buffer.length;
  }

  fs.writeFileSync(filePath, Buffer.concat([header, ...dirEntries, ...pngEntries.map((e) => e.buffer)]));
}

async function buildSquircleMaster(sourcePath) {
  // Full-bleed 1024x1024 already keeps both ear tips cleanly inside the 22% squircle curve
  return sharp(sourcePath).resize(1024, 1024).png().toBuffer();
}

async function buildCircleMaster(sourcePath) {
  // Extend top and sides using exact edge-pixel copy so there is zero color seam at the boundary
  return sharp(sourcePath)
    .resize(874, 874)
    .extend({
      top: 150,
      bottom: 0,
      left: 75,
      right: 75,
      extendWith: 'copy',
    })
    .resize(1024, 1024)
    .png()
    .toBuffer();
}

async function generate() {
  const sourcePath = path.join(__dirname, 'icon-source.png');
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Missing source artwork: ${sourcePath}`);
  }

  const outDir = path.join(__dirname, '..', 'assets');
  fs.mkdirSync(outDir, { recursive: true });

  const squircleMaster = await buildSquircleMaster(sourcePath);
  const circleMaster = await buildCircleMaster(sourcePath);

  const desktopSquircle = await sharp(squircleMaster)
    .resize(SIZE, SIZE)
    .composite([{ input: squircleMaskSvg(SIZE, 56), blend: 'dest-in' }])
    .png()
    .toBuffer();

  fs.writeFileSync(path.join(outDir, 'icon.png'), desktopSquircle);

  // Compact 64x64 header badge for renderer UI
  const uiAssetsDir = path.join(__dirname, '..', 'src', 'assets');
  fs.mkdirSync(uiAssetsDir, { recursive: true });
  await sharp(squircleMaster)
    .resize(64, 64)
    .composite([{ input: squircleMaskSvg(64, 14), blend: 'dest-in' }])
    .png()
    .toFile(path.join(uiAssetsDir, 'app-badge.png'));

  // Multi-resolution ICO (16, 32, 48, 256)
  const icoSizes = [16, 32, 48, 256];
  const icoEntries = [];
  for (const s of icoSizes) {
    const r = Math.max(3, Math.round((56 / 256) * s));
    const buf = await sharp(squircleMaster)
      .resize(s, s)
      .composite([{ input: squircleMaskSvg(s, r), blend: 'dest-in' }])
      .png()
      .toBuffer();
    icoEntries.push({ size: s, buffer: buf });
  }
  writeMultiIco(path.join(outDir, 'icon.ico'), icoEntries);

  // Tray state cat-ear clock icons (blue-pink palette for idle/focus)
  const trayStates = [
    ['tray-idle.png', '#93c5fd', '#1e293b', '#f9a8d4'],
    ['tray-focus.png', '#60a5fa', '#1e3a5f', '#f472b6'],
    ['tray-rest.png', '#34d399', '#143d2e', '#ffffff'],
    ['tray-paused.png', '#fbbf24', '#3f2e12', '#ffffff'],
  ];

  for (const [name, earStroke, faceFill, handColor] of trayStates) {
    await sharp(Buffer.from(trayCatSvg(earStroke, faceFill, handColor)))
      .resize(32, 32)
      .png()
      .toFile(path.join(outDir, name));
  }

  // Android launcher & status-bar icons (PNG only, preserving no-adaptive-XML convention)
  const androidResDir = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
  if (fs.existsSync(androidResDir)) {
    const launcherDensities = [
      ['mipmap-mdpi', 48],
      ['mipmap-hdpi', 72],
      ['mipmap-xhdpi', 96],
      ['mipmap-xxhdpi', 144],
      ['mipmap-xxxhdpi', 192],
    ];

    for (const [folder, px] of launcherDensities) {
      const targetDir = path.join(androidResDir, folder);
      fs.mkdirSync(targetDir, { recursive: true });
      const radius = Math.max(8, Math.round(px * 0.22));

      await sharp(squircleMaster)
        .resize(px, px)
        .composite([{ input: squircleMaskSvg(px, radius), blend: 'dest-in' }])
        .png()
        .toFile(path.join(targetDir, 'ic_launcher.png'));

      await sharp(circleMaster)
        .resize(px, px)
        .composite([{ input: circleMaskSvg(px), blend: 'dest-in' }])
        .png()
        .toFile(path.join(targetDir, 'ic_launcher_round.png'));

      await sharp(squircleMaster)
        .resize(px, px)
        .png()
        .toFile(path.join(targetDir, 'ic_launcher_foreground.png'));
    }

    const statDensities = [
      ['drawable-mdpi', 24],
      ['drawable-hdpi', 36],
      ['drawable-xhdpi', 48],
      ['drawable-xxhdpi', 72],
      ['drawable-xxxhdpi', 96],
    ];

    for (const [folder, px] of statDensities) {
      const targetDir = path.join(androidResDir, folder);
      fs.mkdirSync(targetDir, { recursive: true });
      await sharp(Buffer.from(statCatSvg()))
        .resize(px, px)
        .png()
        .toFile(path.join(targetDir, 'ic_stat_icon.png'));
    }
  }

  console.log('Generated painterly blue-pink catgirl desktop, tray, and Android icons');
}

generate().catch((err) => {
  console.error(err);
  process.exit(1);
});
