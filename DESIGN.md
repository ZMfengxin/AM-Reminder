# Design System — AM提醒器 v2

## Aesthetic Direction

Apple / macOS Native Desktop Widget style: clean neutral surfaces, 1px hairline borders, compact bento micro-widgets, crisp `tabular-nums` numerals, restrained semantic color, and zero decorative clutter.

## Color System (OKLCH)

Anchor seed: `232deg` harbor cobalt (`oklch(0.56 0.15 232)`).
Palette strategy: **Restrained** — neutral surfaces (`>= 90%`) + purposeful semantic accents (`<= 10%`).

### Light Theme
- `--bg`: `oklch(0.972 0.002 232)` (window canvas)
- `--surface`: `oklch(1.000 0.000 0)` (widget card surface)
- `--surface-2`: `oklch(0.946 0.004 232)` (segmented track, control wells)
- `--surface-hover`: `oklch(0.924 0.005 232)`
- `--border`: `oklch(0.896 0.005 232)` (1px hairline border)
- `--ink`: `oklch(0.185 0.010 232)` (primary text, `> 12:1` on surface)
- `--muted`: `oklch(0.470 0.012 232)` (secondary text, `>= 5:1` on bg)
- `--subtle`: `oklch(0.560 0.010 232)` (tertiary captions)

### Dark Theme
- `--bg`: `oklch(0.130 0.003 232)` (near-black canvas)
- `--surface`: `oklch(0.185 0.004 232)` (elevated widget surface)
- `--surface-2`: `oklch(0.235 0.005 232)` (segmented track, control wells)
- `--surface-hover`: `oklch(0.270 0.006 232)`
- `--border`: `oklch(0.285 0.006 232)` (1px hairline border)
- `--ink`: `oklch(0.958 0.003 232)` (primary text)
- `--muted`: `oklch(0.700 0.008 232)` (secondary text)
- `--subtle`: `oklch(0.590 0.008 232)` (tertiary captions)

### Semantic Accents (Consistent White Text on Saturated Fills)
- `--primary-fill`: `oklch(0.560 0.150 232)` (focus/work active fill; pairs with `oklch(0.990 0 0)` text)
- `--primary-fill-hover`: `oklch(0.505 0.155 232)`
- `--primary-text`: Light `oklch(0.500 0.150 232)` / Dark `oklch(0.730 0.135 232)`
- `--primary-tint`: Light `oklch(0.945 0.030 232)` / Dark `oklch(0.245 0.040 232)`
- `--rest-fill`: `oklch(0.555 0.135 158)` (rest mode active fill; pairs with `oklch(0.990 0 0)` text)
- `--rest-text`: Light `oklch(0.470 0.130 158)` / Dark `oklch(0.730 0.125 158)`
- `--rest-tint`: Light `oklch(0.945 0.030 158)` / Dark `oklch(0.245 0.040 158)`
- `--warning-fill`: `oklch(0.620 0.140 70)` (paused / DND indicator)
- `--warning-text`: Light `oklch(0.490 0.135 68)` / Dark `oklch(0.760 0.125 72)`
- `--danger-fill`: `oklch(0.565 0.185 25)` (destructive reset/delete; pairs with `oklch(0.990 0 0)` text)
- `--danger-text`: Light `oklch(0.510 0.175 25)` / Dark `oklch(0.720 0.160 25)`

## Typography

- **Font stack**: `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Segoe UI Variable", "Segoe UI", "PingFang SC", "Microsoft YaHei UI", sans-serif` (zero bundled multi-MB font blobs).
- **Scale**:
  - Hero Timer Numeral: `52px` (`3.25rem`), weight `600`, `tabular-nums`, letter-spacing `-0.02em`
  - Mini Widget Numeral: `30px` (`1.875rem`), weight `600`, `tabular-nums`, letter-spacing `-0.02em`
  - Section Title: `15px`, weight `600`
  - Body / Row Label: `13.5px`, weight `500` / `400`
  - Micro Caption / Badge: `11.5px`, weight `500`

## Layout & Surface Rules

- **No ghost cards**: Use crisp `1px solid var(--border)` hairlines on widget cards; reserve soft shadows (`0 4px 12px`) solely for elevated popovers/floating widgets.
- **No decorative side-stripes**, **no gradient text**, **no over-rounded cards** (cards max `16px` radius, inner controls `8px–10px`, pills `9999px`).
- **Apple-style segmented controls** for top-level navigation (`计时` / `统计` / `设置`) and binary/mode switches (`倒计时` / `正计时`).
- **Motion**: `180ms cubic-bezier(0.22, 1, 0.36, 1)` for state transitions; instant or opacity-only under `prefers-reduced-motion: reduce`.
