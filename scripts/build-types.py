"""Write the SRS types of a notebook: python3 scripts/build-types.py <the srs command>
Use the build of srs that `fetch-srs.mjs` names (its release has one for each system): a newer one may write a data model the sketchbook's engine cannot read.
Every type and field of src/adapters/srs/notebook.srspkg.json is said here, with a sentence on each. An id follows from a name, so building again gives the same package.
To change something: only add, raise VERSION, and keep what was published as it is, or notebooks already kept cannot take the new package."""
import json,subprocess,uuid,sys,os,tempfile
C=sys.argv[1]; VERSION='1.13.0'; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../src/adapters/srs/notebook.srspkg.json')
W=tempfile.mkdtemp(prefix='sketchbook-types-'); R=os.path.join(W,'repo'); os.mkdir(R)
bad=0
def srs(*a,i=None):
    global bad
    p=subprocess.run([C,*a,'--repo',R],input=json.dumps(i) if i is not None else None,capture_output=True,text=True)
    try: d=json.loads(p.stdout)
    except Exception: d={'ok':False,'raw':p.stdout+p.stderr}
    if not d.get('ok'): bad+=1; print('FAIL',a,(i or {}).get('name'),json.dumps(d)[:600])
    return d
NS='org.greenman.sketchbook'; T='2026-12-28T00:00:00Z'; u=lambda n:str(uuid.uuid5(uuid.NAMESPACE_URL,NS+'/'+n))
S=dict(datatype='string');N=dict(datatype='number');I=dict(datatype='integer');B=dict(datatype='boolean')
one=lambda t:dict(datatype='ref',mode='inline',rangeType=dict(typeId=u('t/'+t),typeVersion=1)); many=lambda t:dict(one(t),cardinality='list')
ref=lambda t:dict(datatype='ref',mode='reference',rangeType=dict(typeId=u('t/'+t),typeVersion=1)); refs=lambda t:dict(ref(t),cardinality='list')
en=lambda *v:dict(datatype='string',valueDomain='closed',allowedValues=list(v))
F={};done=set()
def field(n,ft,says): F[n]=(ft,says)
def typ(n,says,fs):
    fs=fs.split()
    for f in fs:
        f=f.rstrip('?')
        if f in done: continue
        done.add(f); ft,d=F[f]; srs('field','create',i=dict(id=u('f/'+f),namespace=NS,name=f,version=1,description=d,aiGuidance=dict(purpose=d),fieldType=ft,createdAt=T))
    srs('type','create',i=dict(id=u('t/'+n),namespace=NS,name=n,version=1,description=says,aiGuidance=dict(purpose=says),fields=[dict(fieldId=u('f/'+f.rstrip('?')),order=k,required=not f.endswith('?')) for k,f in enumerate(fs)],createdAt=T,**({'identityFieldId':u('f/name')} if 'name' in fs else {})))
srs('repo','create','--namespace',NS,'--title','Sketchbook types','--package-id',u('package'),'--package-name','notebook','--package-version',VERSION)
m=' Metres on the body.'
field('name',S,'What it is called on the screen.'); field('key',S,'The sketchbook’s own id for it. The sketchbook’s commands take this id.')
field('x',N,'Metres from the middle of the body, as seen from the side it is on.'); field('y',N,'Metres above the floor.')
typ('point','A place on the body, seen from the front or the back.','x y')
field('pin_id',S,'The pin’s name within its half: in (where the neck ends), hem, or one of its own.'); field('corner',B,'The thread turns sharply here. Left out, it runs smoothly through.')
typ('pin','A pin that holds the thread of an edge.','pin_id x y corner?')
field('right',many('pin'),'The pins of the right half, from the middle of the top round the side to the middle of the hem. x is from 0 up.')
field('left',many('pin'),'The pins of the left half, as if it were a right one. Left out, the left is the same as the right and stays so.')
field('back_top',many('point'),'The top edge of the back where it is not the front’s, middle first.'); field('back_hem',many('point'),'The hem of the back where it is not the front’s, middle first.')
typ('edge','The shape of a garment: a taut thread held by pins. The thread between them is not kept, since it follows from the pins.','right left? back_top? back_hem?')
for f,d in dict(hips='the hips',back='the back',shoulders='the shoulders',arm_l='the left upper arm',fore_l='the left forearm',arm_r='the right upper arm',fore_r='the right forearm',thigh_l='the left thigh',calf_l='the left calf',thigh_r='the right thigh',calf_r='the right calf').items(): field('turn_'+f,N,f'How far {d} is turned from the straight figure, in degrees.')
typ('pose','How the figure stands on a sheet.',' '.join('turn_'+f for f in 'hips back shoulders arm_l fore_l arm_r fore_r thigh_l calf_l thigh_r calf_r'.split()))
field('ink',S,'The document id of the attached picture of everything drawn.'); field('lines',S,'The document id of the attached picture of the pen’s lines alone, which part one garment from the next.'); field('pose',one('pose'),'How the figure stands. Left out, it stands straight.')
typ('sketch','A sheet of paper with an outfit drawn on it.','name key ink lines pose?')
field('number',I,'Which try at the garment it is, from 1.'); field('edge',one('edge'),'The shape.'); field('front',S,'The document id of the attached picture drawn on the front.'); field('back',S,'The document id of the attached picture drawn on the back.')
typ('tracing','One try at a garment on its own sheet of tracing paper: its edge, and what is drawn on it.','name key number edge front back')
field('side',en('front','back'),'The side a line was drawn on.'); field('line',many('point'),'The line, from edge to edge of the cloth.'); typ('seam','A seam of one’s own, cut across a pattern.','key side line')
field('kind',S,'What kind of garment it is, by its id in the sketchbook’s library: top, dress, skirt, trousers.')
field('traced_from',S,'The key of the tracing it was cut from. That tracing may be in the basket.'); field('tracing_unchanged',B,'The tracing has not changed since the pattern was cut.'); field('sleeves',B,'Whether it has sleeves, where that was said. Left out, the drawing decides.'); field('sleeve',S,'The sleeve it is cut with instead of the drawn one, by its id in the library.'); field('seams',many('seam'),'Seams of one’s own, in the order they were cut.')
typ('pattern','What the cloth is cut by: an edge of its own, which can be refined after it was cut from a tracing.','name key kind edge traced_from tracing_unchanged sleeves? sleeve? seams?')
field('cloth',S,'The cloth, by its id in the library.'); field('colour',S,'The dye, as #rrggbb.'); field('print',S,'The print, by its id in the library. none is no print.'); field('sketch_through',N,'How strongly the sketch shows on the cloth, from 0 to 1.')
typ('made','What a garment is made of.','cloth colour print sketch_through')
field('piece',S,'The piece of the pattern, by its key. A key without .l or .r is the piece and its twin.')
typ('piece-made','What one piece is made of, where it differs from its garment.','piece cloth? colour? print?')
typ('piece-paint','What is painted on one piece.','piece ink')
field('making',S,'The standard element, by its id in the library: the front, a slit, the waist.'); field('choice',S,'What was chosen for it, by its id in the library.'); typ('making-said','What was said of one standard element of a garment.','making choice')
for f,d in dict(arm_l='the left arm',arm_r='the right arm',legs='the legs').items(): field('follows_'+f,B,f'The drawing followed {d} of the posed figure.')
typ('limbs-followed','Which limbs of a posed figure a garment was drawn along.','follows_arm_l follows_arm_r follows_legs')
field('sketch',ref('sketch'),'The sketch it was traced from.'); field('tracings',refs('tracing'),'Its tries, the first one first.'); field('made_of',one('made'),'What it is made of.'); field('makings',many('making-said'),'What was said of its standard elements. One left out is plain.')
field('pieces',many('piece-made'),'The pieces made of something else than the garment.'); field('paint',many('piece-paint'),'What is painted on its pieces.'); field('pattern',ref('pattern'),'The pattern it is cut by. Left out, it is not cut yet and cannot be worn.'); field('pattern_before',ref('pattern'),'The pattern it had before this one.'); field('limbs',one('limbs-followed'),'Which limbs its drawing followed on a posed sheet.')
typ('garment','A garment. It is one thing, whichever outfits wear it.','name key kind sketch tracings made_of makings? pieces? paint? pattern? pattern_before? limbs?')
field('sketches',refs('sketch'),'The sketches, in order.'); field('wears',refs('garment'),'What its figure has on, from the skin out.')
typ('outfit','An outfit: its sketches, and what its figure wears.','name key sketches? wears?')
field('what',en('sketch','try','garment','outfit'),'What kind of thing was thrown away.'); field('place',I,'Its place in the list it came from, from 0.'); field('outfit_key',S,'The key of the outfit it belongs to.'); field('garment_key',S,'The key of the garment it belongs to.')
typ('worn-in','An outfit a garment was worn in, and where among what it wore.','outfit_key place')
field('worn_in',many('worn-in'),'The outfits that wore it.'); field('thrown_sketch',ref('sketch'),'The sketch.'); field('thrown_tracing',ref('tracing'),'The try.'); field('thrown_garment',ref('garment'),'The garment.'); field('thrown_outfit',ref('outfit'),'The outfit.')
typ('thrown','Something in the basket, with what it takes to put it back where it was.','name key what place outfit_key? garment_key? thrown_sketch? thrown_tracing? thrown_garment? thrown_outfit? worn_in?')
field('saved_version',I,'The version of the sketchbook’s own saved shape these records stand for.'); field('outfits',refs('outfit'),'The outfits, in order.'); field('garments',refs('garment'),'The garments that are not in the basket, in order.'); field('basket',refs('thrown'),'What was thrown away, the last first.')
typ('notebook','The notebook: what is in it, in order. There is one in a repository.','name saved_version outfits? sketches? garments? basket?')
T='2026-12-28T12:00:00Z' # since 1.1.0
field('text',S,'What it says, in plain words.'); field('written',S,'When it was written, as an ISO date and time. No two notes have the same, so it is also their order.')
field('note_kind',en('aim','question','decision'),'What it turned out to be. aim: what someone is after, the feeling or the effect. question: something to be answered. decision: something settled, and why. Left out, it is only a note.')
field('about_outfit',ref('outfit'),'The outfit it is laid on.'); field('about_sketch',ref('sketch'),'The sketch it is laid on.'); field('about_garment',ref('garment'),'The garment it is laid on.')
field('half',en('left','right'),'Which half of the edge the pin is on.'); field('answer_to',S,'The key of the note it answers. Left out, it stands by itself.')
typ('note','Words laid on a thing in the notebook, by the person or an assistant: createdBy says which. It is on one outfit, sketch or garment. On a garment it may be on one piece, or on one pin.','name key text written note_kind? about_outfit? about_sketch? about_garment? piece? pin_id? half? side? answer_to?')
T='2026-12-28T18:00:00Z' # since 1.2.0
field('across',N,'From the left of the repeat, 0 to 100.'); field('down',N,'From the top of the repeat, 0 to 100.'); typ('place-in-repeat','A place in one square repeat of a print, in hundredths of it.','across down')
field('shape',en('dot','box','path'),'What is drawn: a dot, a box, or a path.'); field('at',many('place-in-repeat'),'Where it lies, once for each place: the middle of a dot, the top left corner of a box, or what a path is moved by.')
field('radius',N,'How large a dot is, in hundredths of the repeat.'); field('wide',N,'How wide a box is, in hundredths of the repeat.'); field('high',N,'How high a box is, in hundredths of the repeat.'); field('path',S,'The path, as in SVG, with the commands M L H V C Q Z.')
field('fill',S,'The colour inside: dark or light, a shade or a tint of the dye, or #rrggbb.'); field('stroke',S,'The colour of the line, said as fill is.'); field('stroke_width',N,'How wide the line is, in hundredths of the repeat.')
typ('print-mark','One thing drawn in a repeat. What runs over an edge comes in again at the other side.','shape at? radius? wide? high? path? fill? stroke? stroke_width?')
field('times',I,'How many repeats go across 40 cm of cloth.'); field('marks',many('print-mark'),'What is drawn, the lowest first.')
typ('print','A print made in this notebook: one square repeat. Garments and pieces name it by its key.','name key place times marks')
T='2026-12-28T21:00:00Z' # since 1.3.0
typ('place-along-edge','A place in one repeat of a cut edge: across in hundredths of its width, down in hundredths of its depth.','across down')
field('cuts_hem_of',ref('pattern'),'The pattern whose hem is cut so.'); field('repeat_wide',N,'How wide one repeat is, in metres of cloth. On the garment it comes out a little wider or narrower, so that a whole number goes round.'); field('repeat_deep',N,'How deep it is cut, in metres of cloth.')
field('repeat_line',many('place-along-edge'),'One repeat, straight from each place to the next, from 0 to 100 across and never back. 100 down is the hem as it was drawn.')
typ('edging','How the hem of one pattern is cut: one repeat, said again all along it. A hem without one is plain.','name key cuts_hem_of repeat_wide repeat_deep repeat_line')
T='2026-12-28T23:00:00Z' # since 1.4.0
field('cut_for',ref('pattern'),'The pattern that was cut for these makings.')
typ('pattern-makings','The makings one pattern was cut for: an open front, a slit, a vent. They are the garment’s own as they were when it was cut. A pattern without this record is plain, or was saved before 1.4.0 and is cut as its garment says.','name key cut_for makings')
T='2026-12-28T23:30:00Z' # since 1.5.0
field('along',N,'How far along the edge, from 0 at its one end to 1 at the other. On both edges of a seam the same number is the same place.'); field('right_by',N,'How far to the right it was moved on the flat piece, in metres.'); field('up_by',N,'How far up it was moved on the flat piece, in metres.')
typ('moved-place','A place along an edge, and how far it was moved there.','along right_by up_by')
field('edge_of',ref('pattern'),'The pattern one of whose pieces has this edge.'); field('piece_edge',S,'The edge, by what it is: side, armhole, shoulder, underarm, cuff, outseam, inseam, middle, bust-dart, waist-dart, or seam and the piece beyond it. It ends in .l or .r where the piece does not say the side.')
field('moved_by',many('moved-place'),'How far it was moved from where it was drafted, at places along it. Between two places the change runs smoothly, beyond the first and the last it stays the same.')
typ('moved-edge','One edge of one cut piece, moved by hand. What it is sewn to stays sewn to it, and the longer of the two is eased in.','name key edge_of piece piece_edge moved_by')
T='2026-12-28T23:45:00Z' # since 1.6.0
field('lies_on',ref('garment'),'The garment it was put on.'); field('own_print',ref('print'),'The print, where it is one made in this notebook. Left out, it is one of the library’s, named by print.')
field('put_on',en('front','back','round'),'Where it is seen. round: on the front, and on through to the back, so that the two meet at the side seams.'); field('one_wide',N,'How wide one of them is, in metres on the body. It is as high as it is wide.')
field('turned_by',N,'How far it is turned, in degrees, clockwise as it is seen. Left out, it stands straight.'); field('in_a_row',I,'How many lie side by side, with x and y in the middle of them all. Left out, one.')
typ('placed-print','A print put on a garment once at a place, and not all over. Its square repeat is the picture. It lies over the cloth and runs on over the seams. x and y are its middle.','name key lies_on place print own_print? put_on x y one_wide turned_by? in_a_row?')
T='2026-12-29T00:00:00Z' # since 1.7.0: what goes along when a notebook is handed over, for readers without the sketchbook
field('flat_right',N,'Metres to the right on the flat piece.'); field('flat_up',N,'Metres up on the flat piece, along the grain of the cloth.'); typ('flat-point','A place on a piece of cloth lying flat, its right side up.','flat_right flat_up')
field('outline_points',many('flat-point'),'The line to cut along, from point to point and from the last back to the first.'); typ('cut-outline','A closed line to cut along. There is no cloth to spare in it: what a seam or a hem needs is added by whoever cuts.','outline_points')
field('sewn_piece',S,'The piece it is sewn to, by its key within the same pattern (piece). A dart is sewn to another edge of its own piece.'); field('sewn_edge',S,'The edge of that piece it is sewn to, by its name (piece_edge).'); typ('sewn-to','What an edge is sewn to.','sewn_piece sewn_edge')
field('edge_line',many('flat-point'),'The edge, on the outline of the piece.'); field('edge_long',N,'How long it is, in metres. Of two that are sewn together the longer is eased in.'); field('sewn_to',many('sewn-to'),'What it is sewn to. Left out, it is a free edge, such as a cuff or the top of a skirt.')
typ('cut-edge','A named stretch of the outline of a piece. An edge that something parts, such as a dart, is there as several of the same name. What no edge covers is free: a neck, a hem, an opening.','piece_edge edge_line edge_long sewn_to?')
field('cut_from',ref('pattern'),'The pattern it is a piece of.'); field('outlines',many('cut-outline'),'Its outline. More than one, if it is in several parts or has a hole.'); field('cut_edges',many('cut-edge'),'Its edges that have a name.')
typ('cut-piece','One finished piece of a pattern: cut it once, out of flat cloth. Two that end in .l and .r are a pair, each with a record of its own. It follows from the pattern, and is written down when the notebook is saved as a file, as it was then: to change it, change the pattern.','name key cut_from piece place cloth colour print outlines cut_edges')
field('shelf',en('cloth','print','sleeve','kind'),'What it is, and so which fields name it by its key: cloth, print, sleeve or kind.'); field('surface',en('smooth','twill','knit','wool'),'How the cloth looks close up.'); field('weight',N,'How heavy the cloth is, in kilograms for a square metre.'); field('stretch',N,'How far the cloth gives, from 0 for not at all to 1.'); field('stiffness',N,'How stiff the cloth is, from 0 for limp to 1.'); field('see_through',N,'The share of light the cloth lets through, from 0 to 1. Left out, none.'); field('shiny',B,'The cloth shines.')
typ('library-part','Something from the sketchbook’s own library that this notebook uses, so that its key says something to a reader without the library. It is written down when the notebook is saved as a file.','name key shelf surface? weight? stretch? stiffness? see_through? shiny? times? marks?')
T='2026-12-29T01:00:00Z' # since 1.8.0
field('picture_of',ref('cut-piece'),'The piece it lies on.'); field('piece_picture',S,'The document id of the attached picture: PNG, see-through where nothing is drawn.'); field('picture_wide',N,'How wide it is on the cloth, in metres.'); field('picture_tall',N,'How tall it is on the cloth, in metres.')
typ('piece-picture','What is drawn on one cut piece and does not repeat, as it lies on the flat cloth: prints put on once, and paint over them. The dye and a print all over are not in it. flat_right and flat_up are where its top left corner lies on the piece. It reaches a little over the outline: cut it off there. Written when the notebook is saved as a file.','name key picture_of piece_picture flat_right flat_up picture_wide picture_tall')
T='2026-12-29T02:00:00Z' # since 1.9.0
field('changed_garment',ref('garment'),'The garment that was changed.'); field('changed_sketch',ref('sketch'),'The sketch that was changed.'); field('changed_outfit',ref('outfit'),'The outfit that was changed.')
field('topic',S,'What of it was changed: cloth, prints, drawing, edge, hem, sleeves, seams, pieces, making, pattern, tracings, kind, name, worn, sketches or pose. pieces: the edges of its cut pieces. making: how it opens, its shaping, its slit. worn: what the figure has on. The others are what they say.'); field('last_changed',S,'The last time, as an ISO date and time.'); field('times_changed',I,'How often.')
typ('change','Who changed what of a thing since it was made: createdBy says who, the person or an assistant. One for each thing, topic and person, and not a history. What was taken back is not in it.','name key changed_garment? changed_sketch? changed_outfit? topic last_changed times_changed')
T='2026-12-29T18:00:00Z' # since 1.10.0
field('pairs_of_pattern',ref('pattern'),'The pattern whose edge has these pins.'); field('pairs_of_tracing',ref('tracing'),'The tracing whose edge has these pins.')
field('paired_pins',dict(S,cardinality='list'),'The pins that still move as a pair, by their name (pin_id), which is the same in both halves.')
typ('pin-pairs','Which pins of an edge still move as a pair across the middle, while others were let go and move alone. Only for an edge whose left half is written down. Without this record every pin of such an edge moves alone. Pins on the middle line belong to both halves and are not named.','name key pairs_of_pattern? pairs_of_tracing? paired_pins')
T='2026-12-29T21:00:00Z' # since 1.11.0
field('measurement',en('bust','waist','hip','arm','floor'),'What is measured. bust, waist and hip: round the body, at its fullest, its narrowest and its widest. arm: from the shoulder to the wrist. floor: from the waist down the side to the floor.'); field('metres',N,'How much, in metres.')
typ('body-measurement','One measurement of the body a pattern is cut for.','measurement metres')
field('measured_for',ref('pattern'),'The pattern whose pieces are cut for these measurements.'); field('measured',many('body-measurement'),'Those that were changed. The others are those of the figure in the sketchbook, a fashion drawing with a bust of 0.735, a waist of 0.533, hips of 0.78, an arm of 0.56 and 1.37 from waist to floor.')
typ('pattern-measures','The measurements the pieces of one pattern are cut for, where they are not the figure’s. The outline and the pins of the pattern stay as they were drawn on the figure; its finished pieces (cut-piece) are for these measurements. A pattern without this record is cut for the figure.','name key measured_for measured')
T='2026-12-31T18:00:00Z' # since 1.12.0
field('joint',en('neck','shoulder_l','shoulder_r','elbow_l','elbow_r','wrist_l','wrist_r','hip_l','hip_r','knee_l','knee_r','ankle_l','ankle_r'),'Which joint of the body. l and r are the figure’s own left and right.'); field('dots_right',N,'Dots of the picture from its left edge.'); field('dots_down',N,'Dots of the picture from its top edge.')
typ('joint-place','Where a joint of a printed figure is in the picture of its lines.','joint dots_right dots_down')
field('figure_lines',S,'The document id of the attached picture: PNG, 104 by 280 dots, as high as the page. Black where a printed line shows, grey where a drawing or the edge hid it, see-through where there is none.'); field('joint_places',many('joint-place'),'Where its joints are.')
typ('paper-figure','A figure that is printed in a paper notebook, as a photo of a page showed it, and how somebody said it stands. A notebook repeats its figures: with this one kept, the next photo that shows it needs nobody to say so again. pose is left out for a figure that stands straight.','name key place figure_lines pose? joint_places')
T='2026-12-31T19:00:00Z' # since 1.13.0
field('photo',S,'The document id of the attached picture: JPEG, the page laid flat and in even light.'); field('became',refs('sketch'),'The sketches that were lifted from it, from left to right.')
typ('paper-page','A page of a paper notebook as it was photographed, kept beside the sketches that came from it. Each drawing on it became a sketch of its own, so this is where to see them as they lay on paper.','name key place photo became')
v=srs('repo','validate'); print(json.dumps(v['payload']['summary']),'failures',bad)
if bad or v['payload']['summary']['errors']: sys.exit('Nothing was written.')
srs('package','export','--published-at',T,'--output',OUT); print('written' if not bad else 'NOT written',os.path.normpath(OUT))
