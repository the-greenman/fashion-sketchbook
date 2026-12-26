# Plan

This is a prototype on code meant to last. The data format, the layers and the tests are the ones a release would use. What is not settled is whether it feels right in the hand, and how good the cloth has to be.

## Before a first release

In this order, because each one can change the next.

1. **Try it on the real tablet.** Pen feel, palm rejection, and how fast the cloth runs. Nothing here has been measured on an iPad. If cloth is too slow there, the choices are a coarser mesh or a walk worked out once and played back.
2. **Match the book's figure** (below).
3. **Keep drawings safe.** They live in one browser, and clearing its data loses them. First a whole sketchbook saved to a file and opened again, then sync through a second `BookStore`.
4. **Put it on the web.** Static files on Cloudflare, with a build that runs the tests first.

## Match the book's figure

A drawing made over a notebook's printed figure follows that figure's outline: weight on one leg, a hand on the hip, feet apart. Ours stands straight. Bringing a photo in bends the drawing to fit, so lines shift and a boot can land between the legs.

Better to bend the figure than the drawing. The page should stand the way the book stands:

- A **stance** is a pose of the same body, kept as data beside the page (`Page.stance`), like its angle. The figure is posed first, and everything after that (seams, sewing, turning) works on whatever figure it is given, as it already does for angles.
- A printed notebook repeats a few figures. Trace each once: set the joints on the photo, and the body is posed so that its outline follows the printed one. After that, choose the stance and the drawing lands without bending.
- `PhotoFit` already asks for the joints. They would pose the figure instead of warping the ink. Limb lengths still differ a little, so a small warp stays, along each limb only.
- Walking starts from the stance and blends into the clip, as it does now from the straight pose.
- Later: find the pale printed outline in the photo and set the joints without help.

To try first: one stance, on one drawing made over the hand-on-hip figure. It works if the drawing's edge meets the body all the way down without being bent. The risk is the hand on the hip, because an arm across the body is where cloth and seams are weakest.

## Cloth

Known weak spots, worst first: wide skirts fall close and bunch between the knees; garments do not push each other; no gathers or pleats.
