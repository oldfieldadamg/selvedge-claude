# Selvedge Studio
Turn a 3D model into a plush sewing pattern. Open dist/index.html in a browser. No dependencies or server.

## Simple steps

The page opens with five steps for people new to sewing:

1. **Model** reads a file or the built-in avocado. It guesses which way is up. If it guessed wrong, tap the picture that stands up, or turn it around. Fleece, minky, cotton or jersey is chosen here too.
2. **Pattern** offers Easy, Medium and Detailed with the number of pieces and seams of each. Change the pieces lets you tap a seam or a piece on the plush.
3. **Size** suggests a size where every piece fits on one sheet of paper. See it sewn shows a simulation of the finished toy.
4. **Fabric** lists the cloth to buy and offers felt, stitching or nothing for each small detail.
5. **Make** builds a guide:

- **Printed guide (PDF).** Shopping list, a map of the pieces, a short explanation of each sewing term, a picture for every seam, then full-size pattern pages for Letter or A4. Print at 100% and measure the 5 cm square on the first pattern page. Pieces larger than a sheet are split over pages with marks for taping.
- **Sew along.** The same steps one at a time on a phone or computer.

An SVG for cutting machines is on the same screen. Models and patterns are never uploaded. Projects are saved in the browser's own database on the device: the model, the choices, the plan and the place in the sewing steps. Clearing the site data removes them.

The amount of stuffing and the fabric sizes are estimates. Sew a scrap test first.

**How much sewing.** Easy smooths the shape more, accepts two flat shapes sooner and counts each extra piece about three times as heavily. Detailed allows about half the stretch of Medium. Easy never takes more pieces and seams than Medium. Some models come out the same at every level, and the page says so.

**Fabric.** Cotton has no give, so its panels may stretch a third less and often get more shaping. Jersey may stretch a third more. The fabric also sets the seam allowance (6 or 8 mm), the needle, the shopping notes and the tips in the guide. These are working values from general sewing advice, not measurements. Pieces are not made smaller for stretchy cloth.

**Changing pieces.** A seam or a dart can be taken out, a limb can become one with the body, a bump can become a separate part, and two limbs can share paper or stop sharing it. The plan is made again around the change. If the cloth would fold over itself, or there is no narrow place for a seam, the change is refused with the reason. Every change can be undone.

Files: easy.js and easy.css (screens and sew-along), change.js (tapping seams and pieces), projects.js (saved projects), cloth.js (fabrics), guide.js (steps, words, pictures, shopping list), pages.js (page layout and taping), pdf.js (PDF writer), example.js (the avocado, made from formulas).

## Advanced page

Add #advanced to the address, or use the link at the bottom of the simple steps. It shares the model and all choices with them, and adds five views (fabric, pieces, as sewn, fit, original model), the seam allowance, symmetry, any fabric width and length, one fabric at a time and the seam length check. A test box and a test ball are included to sew and measure before trusting a larger pattern.

The SVG has the exact fabric width and length in mm, and a 25 mm square to measure. A fit warning applies to the current arrangement, not every possible nesting. Drag the model to turn it, pinch or scroll to zoom, and tap a face or a flat piece to select it.

**Files it opens.** Static triangle geometry from glTF 2.0, GLB, OBJ, and binary or ASCII STL. Choose the companion files together with the model: .bin buffers, images, and the .mtl file of an OBJ. Scene transforms are applied, and rigged meshes open in their default pose. Animation, morph targets and compressed geometry are not supported. OBJ faces must be convex. Models above 6,000 triangles are simplified to 5,000 when opened, up to 250,000 triangles or 32 MB. Textures are read at up to 1024 px, 12 images at most.

## How the planner works

How a model becomes a connected set of cloth pieces:

1. The model is re-moulded into one clean, closed skin, a little like dipping it in soft wax. Loose shells, holes, wrinkles and fur bumps disappear, parts too thin to stuff are thickened, and the colors are copied over. A nearly symmetric model is straightened and made exactly symmetric. A strongly posed one is not, and its two sides are drafted separately.
2. The base-color texture is sampled on the surface. Large color areas become separate fabrics with a seam on the color line, even where that line crosses triangles. Painted shading and texture noise count as one fabric: two areas are only kept apart where the color steps at their border instead of drifting. Cloth hidden under another part takes the color around it. A plain gray mask is reported as an unknown color.
3. The simplest cut is tried first: two flat shapes, as for a star, a fish or a gingerbread figure. If the cloth would have to stretch too much, the shape is taken apart.
4. If the model is symmetric, one half is drafted. Center pieces are cut on a fold and the rest are mirrored pairs. Otherwise both sides are drafted separately.
5. Limbs are found by thickness: large balls are packed into the body, and whatever they cannot reach sticks out. Each limb is taken off at its narrowest place near the body, closed and stuffed separately, then ladder stitched over a marked outline. A neck becomes a sewn seam. No skeleton is needed. A back fin, trunk or tail on the center line stays part of the side pieces, unless it spreads sideways or has another color.
6. Limbs that look alike share their paper. Four legs or eight arms that differ by less than about 1% of the toy's size are drafted once and cut several times. A limb that nearly mirrors itself is cut along its own mirror plane and made exactly even, so one paper piece serves both halves.
7. Panels are cut where that saves more stretch than it costs in sewing. The planner tries single seams, darts and standard cut sets such as front and back, sides with a strip, wedges, or two halves. It rejoins neighbours whose seam saves too little. When no layout is good, it tries again with a stronger dislike of extra pieces. A piece that several limbs share is cut that many more times, so it has to save more. Small scraps on a limb join their neighbour.
8. Both sides of every seam are drafted to one length, within 1.5%. The Seam length check lists them at the finished size.
9. The flat pieces are sewn together and filled in a simulation. When the pattern takes many pieces for its number of parts, or leaves an area without a pattern, softer copies of the model are planned as well and the easiest toy is kept. Two or three of these attempts run at the same time in background workers.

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

The Fit view shows how far the cloth must stretch or ease: about 15% at amber for fleece and minky, 10% for cotton and 20% for jersey, and twice that or more at red. The As sewn view shows the simulated toy: cloth edges keep their length, seams join and stuffing pushes outward, like a balloon. It is a check on the shape, not a forecast. Fabric thickness, real stuffing and measured stretch are not included, no pattern here has been proven in cloth, and the plan needs a scrap test. Part names are guesses from position. The SVG has a section per fabric with notches, seam numbers, nap arrows, placement outlines and a turning gap, plus appliqué and felt templates. Pieces are drawn for the wrong side of the fabric, felt templates for the right side. Files opened without a server plan on the page itself, which pauses while it works.

Which standard cuts come first is learned. train-cuts.cjs generates balls, eggs, tubes, cones, boxes, pears, fins and similar shapes from formulas, measures how flat each cut set makes them, and writes the results to dist/cut-lessons.js. A new region is compared with the most similar shapes there. Every other cut set is still tried, but must win by more. No pattern or model by anyone else was used. Rebuild with node train-cuts.cjs measure 0 40 lessons.jsonl, then node train-cuts.cjs write lessons.jsonl.

Files: remold.js (way up, clean skin, symmetry, levels, the whole run from model to plan), bulges.js (limbs), wishes.js (changes by hand), twins.js (shared paper), sewn.js (virtual sewing), reduce.js (fewer triangles), simplify.js (shades and rounding), details.js (embroidery or appliqué), surface.js (mesh cuts and caps), flatten.js (flattening), shapes.js (standard cuts), cut-lessons.js (learned order), plan.js (symmetry, limbs, panels), pieces.js (stitch lines and marks), sewing.js (the whole plan), sheet.js (SVG), planner.js (background planning and the advanced page), planner-worker.js, viewport.js (3D view), import.js (files).

## Tests

Node only, no packages. Each uses several processor cores for up to a few minutes; add a case name to run one.

| Command | Checks |
| --- | --- |
| node page-check.cjs | One shared scope, the 3D view, the advanced page, background planning, saved projects, the test box and ball |
| node choices-check.cjs | Way up, levels, fabrics, changes by tapping |
| node import-check.cjs | File formats |
| node guide-check.cjs | Order of steps, openings, pages, PDF scale |
| node sewing-check.cjs | An invented creature in eight variants, detail suggestions, standard cuts |
| node toys-check.cjs | Fifteen classic toys made from formulas (toys.cjs): pieces, seams and simulated error of each, and five of them again turned, re-meshed, roughened and shuffled |

Licensed under Apache License 2.0.
