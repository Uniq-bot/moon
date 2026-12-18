# Petaltype

Local Vite studio for animated text bouquets and posters. Run `npm run dev` to open it.

- **Flowers:** The original Velvet Rose is the only starter asset. Upload your own photos to add flowers; **Others** starts empty. Previous uploads stay in browser storage.
- **Timeline:** Pick a bouquet and butterfly motion, then press play or drag the time slider. To animate by hand, choose a track, scrub to a time, set its angle, and add a keyframe. Add another keyframe at a different time. Play interpolates the angles; click a diamond to jump to or edit a keyframe.
- **Poster:** Pick a paper size and add text, images, circles or rectangles. Drag to position or edit coordinates in the inspector. Layers can be reordered and some can be duplicated or removed. Text below the bouquet is covered by the flower silhouette, while text above it remains visible. Preview and export use the same composition.
- **Export:** PNG captures the current pose; GIF renders the full loop. ASCII text export is available in the art workspace. Poster edits and timeline settings last for the current session.

The rose source is generated with `python3 scripts/render-rose.py` (Python Pillow). The generated WebP is checked into the project, so Python isn't needed to run or build Petaltype.
