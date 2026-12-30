#!/bin/sh
# A notebook in, a runway film out:  show/make.sh <notebook.srs> <folder> [shots.json]
#   PYTHON   a Python with warp-lang, numpy and scipy (default python3)      OUTFITS  which ones, by number (default all that can be worn)
#   MOTION   the folder with the recording of a walk (see README)
#   SPACING  metres between points of the cloth (default .007; .005 is finer and slower)      SUBSTEPS (default 40; 70 for .005)
# Can be started again: pictures already there are kept. Delete <folder>/film to take them anew.
set -e
srs=$(realpath "$1"); mkdir -p "$2"; out=$(realpath "$2"); cd "$(dirname "$0")/.."; shots=$(realpath "${3:-show/shots.json}"); py=${PYTHON:-python3}
node show/run-export.mjs "$srs" "$out" "${SPACING:-.007}"
"$py" show/size.py "$out" "$out"
m=$(realpath "${MOTION:-../assets/motion}"); "$py" show/walk.py "$out" "$m"
"$py" show/simulate.py "$out" --substeps "${SUBSTEPS:-40}"
n=$("$py" -c "import json,sys; print(len(json.load(open(sys.argv[1]))['outfits']))" "$out/show.json"); mkdir -p "$out/film"
for i in ${OUTFITS:-$(seq 0 $((n - 1)))}; do
  "$py" - "$shots" "$out" "$i" <<'P'
import json, sys
shots, out, i = sys.argv[1:]; L = json.load(open(shots))
for k, s in enumerate(L): s.update(out=f'{out}/film/{int(i):02d}_{k:02d}_{s["camera"]}_', resume=True)
json.dump(L, open(f'{out}/film/{i}.json', 'w'))
P
  blender -b --python-exit-code 1 -P show/blender/show.py -- "$out" --outfit "$i" --shots "$out/film/$i.json"
done
ffmpeg -y -loglevel error -framerate 24 -pattern_type glob -i "$out/film/*.png" -c:v libx264 -crf 16 -preset slow -pix_fmt yuv420p -movflags +faststart "$out/show.mp4"
echo "$out/show.mp4"
