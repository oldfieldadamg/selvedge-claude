# Selvedge Studio
Turn a 3D model into a plush sewing pattern. Open dist/index.html in a browser. No dependencies or server.

## Simple steps

The page opens with four screens for people new to sewing. Model reads a file or the built-in avocado. Size suggests a size where every piece fits on one sheet of paper, and See it sewn shows a simulation of the finished toy. Fabric lists the cloth to buy and offers felt, stitching or nothing for each small detail. Make builds a guide:

- **Printed guide (PDF).** Shopping list, a map of the pieces, a short explanation of each sewing term, a picture for every seam, then full-size pattern pages for Letter or A4. Print at 100% and measure the 5 cm square on the first pattern page. Pieces larger than a sheet are split over pages with marks for taping.
- **Sew along.** The same steps one at a time on a phone or computer. The place is kept in the browser's local storage. Models and patterns are never uploaded.

An SVG for cutting machines is on the same screen. Advanced tools opens the full page described below, with the same model and choices. Add #advanced to the address to start there.

The amount of stuffing, the fabric sizes and the Easy, Medium or Challenging label are estimates from the size and number of pieces. Sew a scrap test first.

Files: easy.js and easy.css (screens and sew-along), guide.js (steps, words, pictures, shopping list), pages.js (page layout and taping), pdf.js (PDF writer), example.js (the avocado, made from formulas). Run node guide-check.cjs to check the order of steps, the openings, the pages and the PDF scale.

## Advanced tools

Run node check.cjs for calibration checks.
The included prism has two equilateral 60 mm ends and three 100 × 60 mm sides. SVG coordinates are mm. Use poster tiling in a vector editor or print service for oversized sheets. Measure the 25 mm square.
OBJ faces must be convex, consistently wound. Exact duplicate positions are welded. The importer fan-triangulates faces. The greedy unfolder joins adjacent triangles below the bend limit while retaining convex outlines. Existing cuts can be locked, and releasing a lock restores automatic decisions. Results are faceted development nets; the preview estimates stretch while the exported stitch lines retain their drafted sizes. Edge numbers pair the stitch lines. Choose an opening for turning and stuffing. Separate closed components are summed and open surfaces receive visual deformation only.
Licensed under Apache License 2.0.

Import static triangle geometry from glTF 2.0, GLB, and binary or ASCII STL. For external glTF buffers, select the companion files together. Scene transforms are applied. Base-color maps and factors are previewed on 3D and selected flat pieces. Select sidecar images, and the .mtl file of an OBJ, together with the model. Animation is unsupported. Rigged meshes open in their default scene pose. Bake morph targets and decompress geometry before importing. Models above 6,000 triangles are simplified to 5,000 when opened, up to 250,000 triangles or 32 MB. Seams are hidden initially above 1,500 triangles and visible in Seams mode. Shared non-manifold edges are separated into sheets where possible. Set the target longest axis in mm for any input.
Set fabric width and length in mm. The SVG page uses those exact dimensions. A row layout preserves panel orientation, with 7 mm clearances and space for the scale check. A fit warning applies to the current arrangement, not every possible nesting.
Run node import-check.cjs for additional format checks.

The canvas depth buffer resolves visible surface and seam picking per pixel. Enable mesh joins to edit internal triangulation. The optional stuffing preview subdivides a closed, consistently wound shell and applies outward displacement with iterative directional edge constraints. The loading slider is dimensionless. There is no measured force law, bias shear, fiber friction or self-contact. Packed mass is preview volume in litres times the user's calibrated g/L. The 25 g/L default is illustrative. A 90° cut rotation changes both exported orientation and the directional stretch calculation. SVG down arrows indicate fabric length. Test with node preview-check.cjs.

Drag the model to orbit. Tap a face or SVG piece to select it and lock a cut angle. Optimize compares several row orders and 0°/90° rotations while respecting locks. Use explicit locks for directional nap. The model and selected flat piece display base-color textures (up to 12 images at 1024 px). SVGs remain vector cutting patterns. Run node mobile-check.cjs and node parts-check.cjs for interaction, texture sampling and multipart checks.

Select a face to paint it or restore its material. Grain mode rotates the tapped panel by 90°. The arrow is the direction of increasing fabric length, even on the subdivided shell. In Seams mode tap a dashed join to cut, a solid seam to force a join, or a colored override to release it. The percentage varies the automatic bend threshold from 1 to 175 degrees. Only convex nets are accepted. Edits are session-local. New panels after seam edits may need fresh color and angle assignments.

Mirror edits uses reflected vertex positions across a centered X, Y or Z plane. Auto selects the most matched panel outlines. Mirrored grain compensates for differences in local pattern coordinates. Seam mirroring requires matching mesh edges. Assembly explodes edge-connected parts, falling back to separate pattern panels on a connected model. The suggested order ranks smaller surface areas first. Inspect attachment locations, openings and sewing access before cutting.

## Sewing plan workflow

Imports over 250 triangles start in Sewing plan. It drafts a connected set of cloth pieces instead of separate solids:

1. The model is re-moulded into one clean, closed skin, a little like dipping it in soft wax. Loose shells, holes, wrinkles and fur bumps disappear, parts too thin to stuff are thickened, and the colors are copied over. A nearly symmetric model is straightened and made exactly symmetric. A strongly posed one is not, and its two sides are drafted separately.
2. The base-color texture is sampled on the surface. Large color areas become separate fabrics with a seam on the color line, even where that line crosses triangles. Painted shading and texture noise count as one fabric: two areas are only kept apart where the color steps at their border instead of drifting. Cloth hidden under another part takes the color around it. A plain gray mask is reported as an unknown color.
3. The simplest cut is tried first: two flat shapes, as for a star, a fish or a gingerbread figure. If the cloth would have to stretch too much, the shape is taken apart.
4. If the model is symmetric, one half is drafted. Center pieces are cut on a fold and the rest are mirrored pairs. Otherwise both sides are drafted separately.
5. Limbs are found by thickness: large balls are packed into the body, and whatever they cannot reach sticks out. Each limb is taken off at its narrowest place near the body, closed and stuffed separately, then ladder stitched over a marked outline. A neck becomes a sewn seam. No skeleton is needed. A back fin, trunk or tail on the center line stays part of the side pieces, unless it spreads sideways or has another color.
6. Limbs that look alike share their paper. Four legs or eight arms that differ by less than about 1% of the toy's size are drafted once and cut several times. A limb that nearly mirrors itself is cut along its own mirror plane and made exactly even, so one paper piece serves both halves.
7. Panels are cut where that saves more stretch than it costs in sewing. The planner tries single seams, darts and standard cut sets such as front and back, sides with a strip, wedges, or two halves. It rejoins neighbours whose seam saves too little. Tune this with Shaping under Planning options.
8. Both sides of every seam are drafted to one length, within 1.5%. The Seam length check lists them at the finished size.
9. The flat pieces are sewn together and filled in a simulation. When the pattern takes many pieces for its number of parts, or leaves an area without a pattern, a softer copy of the model is planned as well and the easier toy is kept.

Sharing paper, fins cut in one with the sides, halving on the mirror plane and the note about flat bases come from studying published soft-toy patterns and sewing them in the simulation. Only the construction logic was taken. None of their pieces, pictures or measurements are in this repository.

Detail that cloth cannot show is removed first. Models with too many triangles are reduced by edge collapse, and their colors are copied onto the simpler shape. Before panels are cut, bumps and wrinkles are rounded off as strongly as each place allows without moving the surface more than 2.5% of the longest dimension, 5 mm on a 200 mm plush. On a re-moulded model, thin places are rounded less.

Drawn eyes, mouths and small patches are sewn on top instead of being cut into the panels. Each one lies on a single cloth where possible, and the planner suggests what to do with it from its width in the finished plush:

| Width | Suggestion |
| --- | --- |
| Under 0.8 mm, unless it is part of a face | Leave out |
| Under 3 mm | Embroider, a line of backstitch or a few satin stitches |
| Under 8 mm | Embroider, satin stitch |
| 8 mm or more | Appliqué, with smaller parts embroidered on top |

Intricate outlines are embroidered up to 16 mm. An open mouth gets a flat lining. Marks underneath are left out. A patch covering about 7% of the surface or more becomes its own panel. The list updates with the finished size, and a choice made by hand stays. Names such as eye, nose and mouth are guesses from position, pairing and color. These widths are working rules, not measured limits.

The Fit view shows how far the cloth must stretch or ease: about 15% at amber, 30% or more at red. The As sewn view shows the simulated toy: cloth edges keep their length, seams join and stuffing pushes outward, like a balloon. It is a check on the shape, not a forecast. Fabric thickness, real stuffing and measured stretch are not included, no pattern here has been proven in cloth, and the plan needs a scrap test. Part names are guesses from position. The SVG has a section per fabric with notches, seam numbers, nap arrows, placement outlines and a turning gap, plus appliqué and felt templates. Pieces are drawn for the wrong side of the fabric, felt templates for the right side. Files opened without a server plan on the page itself, which pauses while it works.

Which standard cuts come first is learned. train-cuts.cjs generates balls, eggs, tubes, cones, boxes, pears, fins and similar shapes from formulas, measures how flat each cut set makes them, and writes the results to dist/cut-lessons.js. A new region is compared with the most similar shapes there. Every other cut set is still tried, but must win by more. No pattern or model by anyone else was used. Rebuild with node train-cuts.cjs measure 0 40 lessons.jsonl, then node train-cuts.cjs write lessons.jsonl.

Files: remold.js (clean skin, symmetry, the whole run from model to plan), bulges.js (limbs), twins.js (shared paper), sewn.js (virtual sewing), reduce.js (fewer triangles), simplify.js (shades and rounding), details.js (embroidery or appliqué), surface.js (mesh cuts and caps), flatten.js (flattening), shapes.js (standard cuts), cut-lessons.js (learned order), plan.js (symmetry, limbs, panels), pieces.js (stitch lines and marks), sewing.js (the whole plan), sheet.js (SVG), planner.js (screen), planner-worker.js. Run node sewing-check.cjs for an invented creature in eight variants, detail suggestions and the standard cuts. Run node toys-check.cjs for fifteen classic toys made from formulas (toys.cjs): it limits the pieces, seams and simulated error of each, and plans five of them again turned, re-meshed, roughened and shuffled. Both use several processor cores for a few minutes. Add a case name to run one.

## Geometry workflow

Choose Geometry for separate stuffed shapes without shared seams. Models above 6,000 triangles are simplified when opened. Geometry retains the mesh for picking and groups faces into regions using shared edges, concave bends and local thickness changes. Neither a skeleton nor texture data enters segmentation. Small detached details are assigned to the nearest large part. The region target is approximate, especially for disconnected models.

Choose a target and Rebuild regions. Select on the model or sheet. Split takes two seed points in one region, one on each desired part. Merge adds the next tapped region to the selection. Brush transfers nearby faces. Undo reverses region edits. Rebuilding resets template choices. Explode to inspect the boundaries.

Each region drafts an independent closed component for attachment by hand. Four or six identical gores approximate a round form from 21 cross sections along its principal axis. Two matching pieces trace a smoothed convex outline for flatter shapes. Bent, hollow and asymmetric parts may lose detail. Split complex shapes before drafting. The outer ink border indicates allowance for hand cutting, not a cutter toolpath. Check the 25 mm square and sew a scrap sample first. No attachment holes or automatic decoration. Facets retains the previous stretch, stuffing and edge tools separately. Geometry drafts are not simulated.
Run node organic-check.cjs for the worker and unrigged waist fixture.
