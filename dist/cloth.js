// What the fabric changes. Woven cotton has no give, so its panels may stretch
// less and get more shaping; jersey gives more. `gap` is the seam allowance in mm.
// Stretch runs across the arrow on every piece, as on the bolt.
const CLOTHS={
 fleece:{word:'Fleece',about:'Easiest. It doesn’t fray, and small mistakes hardly show.',fit:1,gap:6,needle:'Machine needle: ballpoint, size 80/12 or 90/14. Stitch length 3 mm.',
  buy:'It stretches a little, so don’t overfill the plush or it loses its shape.',cut:'Fleece stretches more one way than the other. The arrow goes across the stretch.',sew:'Let the machine pull the fabric. Don’t stretch it.'},
 minky:{word:'Minky',about:'Softest. It slides around, so use many pins.',fit:1,gap:8,needle:'Machine needle: stretch or ballpoint, size 90/14. Stitch length 3 to 4 mm.',
  buy:'Choose short pile for a first plush. Minky sheds where it’s cut, so keep a vacuum cleaner close.',cut:'Stroke the fabric: the smooth way follows the arrow on every piece, or the colors won’t match.',sew:'Minky slides. Put a pin every 2 to 3 cm.'},
 cotton:{word:'Cotton',about:'Crisp shapes and many prints. It frays, and it often takes more pieces because it doesn’t stretch.',fit:.68,gap:8,needle:'Machine needle: universal, size 80/12. Stitch length 2.5 mm.',
  buy:'Wash and iron it first, because cotton can shrink.',cut:'Line up the arrow with the straight edge of the fabric. With a print, check which way up it goes.',sew:'Cotton frays. Handle the edges gently, and clip the curves well before turning.'},
 jersey:{word:'Jersey',about:'T-shirt fabric. Very stretchy, so it comes out rounder.',fit:1.3,gap:6,needle:'Machine needle: ballpoint or jersey, size 80/12. Use a narrow zigzag stitch.',
  buy:'Iron stretchy interfacing onto the back first. Without it, jersey grows when stuffed and loses its shape.',cut:'Jersey curls at the edges. Lay it flat without pulling, with the arrow across the stretch.',sew:'Don’t pull the fabric while sewing, or the seam gets wavy.'}
};
const clothNamed=name=>CLOTHS[name]||CLOTHS.fleece;
