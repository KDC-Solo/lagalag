# Icon sources

Original art for the Lagalag mark: a road winding up to a peak under the moon.
`icon-art.svg` is the drawing; `icon.svg` (rounded tile, for desktops and the
manifest's "any" purpose), `icon-maskable.svg` (full bleed, art inside the 80%
safe zone, for Android's masks) and `icon-apple.svg` (full bleed; iOS rounds it)
wrap it. `public/favicon.svg` is the small version for browser tabs (peak and
moon only), and `src/ui/BrandMark.tsx` draws the same small mark in the header.

Regenerate the PNGs with `rsvg-convert` (see the commit that added this file):
pwa-192/512 from icon.svg, pwa-maskable-512 from icon-maskable.svg,
apple-touch-icon (180) from icon-apple.svg, favicon.ico (16/32/48) from
public/favicon.svg.
