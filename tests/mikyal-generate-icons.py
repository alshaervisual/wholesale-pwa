"""Regenerate the web installation icons from the approved Lucide mark."""
from pathlib import Path
from io import BytesIO
import re, subprocess, tempfile
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]; I=ROOT/'icons'
path_data=re.search(r"'layers': \[(.*?)\],",(ROOT/'js/icons.js').read_text())[1]
paths=re.findall(r"'([^']+)'",path_data); assert len(paths)==3
mark=''.join(f'<path d="{d}"/>' for d in paths)
def svg(radius):
 return f'<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" rx="{radius}" fill="#006452"/><g transform="translate(108 108) scale(12.3333333333)" fill="none" stroke="#fff" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">{mark}</g></svg>\n'
(I/'icon.svg').write_text(svg(144))
with tempfile.TemporaryDirectory() as tmp:
 def raster(radius):
  f=Path(tmp)/'icon.svg'; f.write_text(svg(radius)); data=subprocess.check_output(['magick','-background','none',str(f),'png32:-']); return Image.open(BytesIO(data)).convert('RGBA')
 rounded=raster(144); opaque=raster(0)
 for n,path,img in [(192,I/'icon-192.png',rounded),(512,I/'icon-512.png',rounded),(512,I/'icon-maskable-512.png',opaque),(180,I/'apple-touch-icon.png',opaque),(32,I/'favicon-32.png',rounded)]:
  img.resize((n,n),Image.Resampling.LANCZOS).save(path,optimize=True)
 rounded.save(ROOT/'favicon.ico',format='ICO',sizes=[(16,16),(32,32),(48,48)])
