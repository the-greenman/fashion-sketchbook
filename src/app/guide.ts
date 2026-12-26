/**
 * The style and interaction guide, as data: the page that shows it, and the review of it, both read this.
 * `now` is how the sketchbook works today, `new` is proposed, `test` has a question to answer first.
 */
export type State = 'now' | 'new' | 'test'
export interface Rule { id: string; title: string; text: string; state: State; why?: keyof typeof SOURCES }

export const SOURCES = {
  hands: { name: 'Pen + Touch = New Tools, Microsoft Research, 2010', url: 'https://www.microsoft.com/en-us/research/publication/pen-touch-new-tools/', found: 'They watched people use real paper and notebooks. Their advice: the pen writes, touch manipulates, and the two together make new tools. Hold a picture and drag a copy off it with the pen; hold it and cross it with the pen to cut it.' },
  apple: { name: 'Apple Pencil and Scribble, Human Interface Guidelines', url: 'https://developer.apple.com/design/human-interface-guidelines/apple-pencil-and-scribble', found: 'The pencil marks the moment it touches, with no button first. Every control answers to the pencil too. Controls keep clear of either hand. Hovering may show what will happen, but never does anything.' },
  clear: { name: 'Flat UI elements cause uncertainty, Nielsen Norman Group, 2017', url: 'https://www.nngroup.com/articles/flat-ui-less-attention-cause-uncertainty/', found: 'People took 22% longer to find where to click when buttons did not look like buttons. Edges and shadows earn their place where something can be pressed.' },
  procreate: { name: 'Gestures, Procreate handbook', url: 'https://help.procreate.com/procreate/handbook/interface-gestures/gestures', found: 'Two fingers tapped undo. Many people who draw on a tablet already have this in their hands. It also offers on-screen Undo and Redo buttons for one finger.' },
  edges: { name: 'Writing on Paper, Teehan+Lax, on the app Paper', url: 'https://teehanlax.com/blog/writing-on-paper/', found: 'Paper took nearly all controls away and used swipes from the edge of the screen. That got in the way of drawing fine detail near the edge of the page.' },
  web: { name: 'Pointer Events, W3C', url: 'https://www.w3.org/TR/pointerevents3/', found: 'Some tablets ignore fingers while the pen is down, and a web page cannot change that. So anything that needs both at once has to be tried on the real tablet first.' },
}

export const STYLE: Rule[] = [
  { id: 'S1', state: 'new', title: 'Each material means one thing', text: 'Paper is drawn on and read. Cloth holds the tools. Thread says things belong together. The red pin marks what is chosen. Nothing is there only to look nice: no coffee cup, no tape that holds nothing.' },
  { id: 'S2', state: 'now', title: 'The drawing is the loudest thing', text: 'The worktop, the cloth and the slips stay quiet and plain. Bright colour belongs to the drawing and to the pin.' },
  { id: 'S3', state: 'now', title: 'The page is pure white, day and night', text: 'No grain or tint under the drawing, or its colours would lie. The feel of a notebook comes from the edges: the sheets beneath, the shadow, the tabs.' },
  { id: 'S4', state: 'new', title: 'One lamp, three heights', text: 'Light comes from the top left. Things lie flat on the worktop, rest on something, or are lifted. What is in your hand is always the highest.' },
  { id: 'S5', state: 'new', title: 'If you can press it, it has an edge', text: 'A label has thickness, a tab sticks out, a tool sits in its roll. Words printed flat on paper cannot be pressed.', why: 'clear' },
  { id: 'S6', state: 'new', title: 'Red is only for the pin', text: 'One red pin wherever something is chosen: a tool, a cloth, a garment, a page. The main action is a dark woven label instead, so red never means two things. Colour is never the only sign.' },
  { id: 'S7', state: 'new', title: 'Two kinds of lettering', text: 'Hand lettering for names you gave: pages, garments, prints. Plain print for everything the sketchbook says. Nothing smaller than 13 pixels.' },
  { id: 'S8', state: 'now', title: 'Big enough for a thumb', text: 'Anything you press is 44 pixels or larger, with the pen as well as a finger.', why: 'apple' },
  { id: 'S9', state: 'new', title: 'Textures are felt, not looked at', text: 'Weave, grain and stitches are faint, still, and never behind a paragraph strongly enough to notice. They are small pictures drawn once, so they cost the tablet nothing.' },
  { id: 'S10', state: 'new', title: 'Things move like things', text: 'A tool lifts out, a label goes down when pressed, a slip slides in. A fifth of a second, no bouncing. All of it stops when the device asks for less motion.' },
  { id: 'S11', state: 'now', title: 'Plain words', text: 'Labels say what happens. Messages say what happened, then what you can do. Nothing technical, nothing cheerful.' },
]
export const HANDS: Rule[] = [
  { id: 'I1', state: 'new', title: 'The pen always marks', text: 'In a garment or a print it draws the moment it touches, with nothing to press first. At the outfit, where nothing is drawn, it picks things up. Today the sketchbook opens with the eyedropper in hand; it should open with the pen, and the eyedropper should go back in the roll after one use.', why: 'apple' },
  { id: 'I2', state: 'new', title: 'Fingers choose and move', text: 'On the page a finger tap chooses a garment, and two fingers move and enlarge the page. A finger never draws once a pen has been used. Today fingers do nothing on the page unless the hand is picked up. In Turn, a finger turns the figure, as now.', why: 'hands' },
  { id: 'I3', state: 'now', title: 'No pen, no problem', text: 'Without a pen, a finger or a mouse draws.' },
  { id: 'I4', state: 'new', title: 'Two fingers undo, three redo', text: 'A quick tap anywhere on the page. There is no redo at all today, so it gets a button as well.', why: 'procreate' },
  { id: 'I5', state: 'test', title: 'Hold it, and the pen does more', text: 'Hold a garment with a finger and drag off it with the pen to copy it. Hold it and draw across it to cut it. Faster than changing tools, if your tablet lets a finger and the pen work together.', why: 'web' },
  { id: 'I6', state: 'new', title: 'Every gesture has a button', text: 'A gesture is a shortcut, never the only way. No swipes from the edge of the screen: people draw there.', why: 'edges' },
  { id: 'I7', state: 'new', title: 'Tools sit on your other side', text: 'The roll is on the left for a right hand. One switch moves it to the right for a left hand, and the slips change sides with it.', why: 'apple' },
  { id: 'I8', state: 'test', title: 'The pen shows its mark before it lands', text: 'Held just above the page, it shows the size and colour it will draw. Only newer pencils and tablets can do this. Hovering never does anything else.', why: 'apple' },
]
export const FLOW: Rule[] = [
  { id: 'I9', state: 'now', title: 'Depth unfolds beside the thing', text: 'Tap a garment and its slip opens next to it. The rest is under More. One slip at a time, and never a second slip on top of the first.' },
  { id: 'I10', state: 'new', title: 'Dressing and drawing are different levels', text: 'At the outfit you put things together: the wardrobe is open, garments go on, come off and change order, and there are no drawing tools. Go into a garment and it becomes a drawing: the tool roll appears, that garment comes close, and the rest of the outfit fades back. Today both happen on the same page with the same tools.' },
  { id: 'I11', state: 'new', title: 'Go in, come out', text: 'Outfit, garment, part, print. Tap a thing to go into it, tap beside it to come out, and the row at the top always says where you are. You tried this and it worked.' },
  { id: 'I12', state: 'test', title: 'A pattern stands between the drawing and the dress', text: 'The drawing may be as rough as you like. Before it is sewn it becomes a pattern: clean curves, true corners, a front and a back whose seams match, a finished hem. You see it laid over your drawing and can pull it into shape. The cloth is sewn from the pattern, never from the pencil edge. The first test of this works: four drawings became real patterns and clean dresses. The sketchbook itself still sews the pencil edge.' },
  { id: 'I13', state: 'now', title: 'What you look at, and how', text: 'The level is what. Page, Turn and Walk are how. Changing one never changes the other.' },
  { id: 'I14', state: 'now', title: 'Nothing stops you', text: 'The sketchbook never asks “are you sure?” and never refuses to turn a page. If something is unfinished it is marked, waits where it is, and has a button that settles it.' },
  { id: 'I15', state: 'new', title: 'Everything can be taken back', text: 'Undo reaches every change, and redo puts it back. A cut or a separation can be taken back at any time, from the garment itself, as now.' },
  { id: 'I16', state: 'now', title: 'Your drawing is never replaced', text: 'Cloth, colour and prints are laid over the pencil, which stays underneath as you drew it.' },
  { id: 'I17', state: 'new', title: 'It always answers', text: 'Every press shows something at once. Anything longer than a second says what it is doing, and you can keep drawing.' },
  { id: 'I18', state: 'new', title: 'A garment is one thing, worn in many outfits', text: 'Change it and it changes in every outfit it is part of. Only Make a copy gives you one of your own. When you are in a garment, its page lies on a small stack: one sheet for each other outfit it is in, sticking out at the side with a thumbnail on its corner. Pull a sheet out to see the garment in that outfit.' },
  { id: 'I19', state: 'new', title: 'Cloth, colour and print are three choices', text: 'Cloth is how it falls and how its surface looks. Colour is its dye. Print is what is printed on it. Changing one never changes the other two. Today they come as a set, so Wool brings its own brown and its own check.' },
  { id: 'I20', state: 'new', title: 'The sketch holds the idea', text: 'A new drawing is first filled with one plain cloth in its main colour, however many strokes it took to draw. The sketch can be laid back over the cloth at any strength. Ruffles, pleats and trims that you drew are not in that fill: they are pointed out, and added back as details of their own.' },
]
export const LEVELS = [
  { id: 'outfit', name: 'Outfit', text: 'Put it together. Garments from any page go on, come off and change order. The wardrobe is open and the tools are away. Tap a garment on the figure to go into it.' },
  { id: 'garment', name: 'Garment', text: 'Draw it as roughly as you like, then see it as a pattern. The tool roll is out, this garment is close, and only it can be changed.' },
  { id: 'part', name: 'Part', text: 'Dress the area. Choose its cloth, colour or print. The rest of the garment stays in view, but faint.' },
  { id: 'print', name: 'Print', text: 'Draw one repeat. The print is a page of its own, belongs to no garment, and any part can use it.' },
] as const
export const WHO: { what: string; pen: string; finger: string; mouse: string; keys: string }[] = [
  { what: 'Draw', pen: 'Touch the page', finger: 'Only if there is no pen', mouse: 'Drag', keys: 'P pen, C crayon' },
  { what: 'Choose a garment', pen: 'Hand tool, then tap', finger: 'Tap (new)', mouse: 'Hand tool, then click', keys: 'H' },
  { what: 'Move and enlarge the page', pen: '', finger: 'Two fingers (new)', mouse: 'Wheel (new)', keys: '' },
  { what: 'Turn the figure', pen: 'Beside the figure', finger: 'Drag, in Turn', mouse: 'Drag beside the figure, in Turn', keys: '' },
  { what: 'Rub out', pen: 'Eraser', finger: '', mouse: 'Eraser', keys: 'E' },
  { what: 'Cut', pen: 'Scissors, or hold and cross (to test)', finger: '', mouse: 'Scissors', keys: 'X' },
  { what: 'Pick up a colour', pen: 'Eyedropper', finger: 'Eyedropper', mouse: 'Eyedropper', keys: 'I' },
  { what: 'Undo', pen: 'Undo button', finger: 'Two-finger tap (new)', mouse: 'Undo button', keys: 'Ctrl or ⌘ Z' },
  { what: 'Redo (new)', pen: 'Redo button', finger: 'Three-finger tap', mouse: 'Redo button', keys: 'Shift with undo' },
]
