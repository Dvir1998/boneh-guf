# bash qa/sheet.sh <out.png> <w> <h> <path>... — several dev-page shots on one sheet
out=$1; w=$2; h=$3; shift 3; i=0; rm -f /tmp/sh_*.png
for a in "$@"; do node qa/shot.mjs "$a" /tmp/sh_$i.png $w $h | grep -v "GL Driver"; i=$((i+1)); done
python3 - "$out" $w $h $i <<'P'
import sys
from PIL import Image
o,w,h,n=sys.argv[1],*map(int,sys.argv[2:]); c=min(n,max(1,2000//w)); r=-(-n//c); S=Image.new('RGB',(c*w,r*h))
for i in range(n): S.paste(Image.open(f'/tmp/sh_{i}.png'),(i%c*w,i//c*h))
S.save(o)
P
