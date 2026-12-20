#!/usr/bin/env python3
"""Build small, native Lottie JSON from the app's exact Lucide layers paths."""
import ast, json, re
from pathlib import Path
root=Path(__file__).resolve().parent.parent
line=next(l for l in (root/'js/icons.js').read_text().splitlines() if l.startswith("  'layers':"))
paths=ast.literal_eval(line.split(':',1)[1].strip().removesuffix(','))
def lottie_path(path):
 out=[]; inbound=[]; outbound=[]; closed=False
 commands=re.findall(r'([MLCZ])([^MLCZ]*)',path)
 for cmd,s in commands:
  x=[float(n) for n in re.findall(r'-?\d+(?:\.\d+)?',s)]
  if cmd=='Z': closed=True; continue
  end=x[-2:]; last=out[-1] if out else end
  if cmd=='C':
   outbound[-1]=[round(x[0]-last[0],3),round(x[1]-last[1],3)]
   inbound.append([round(x[2]-end[0],3),round(x[3]-end[1],3)])
  else: inbound.append([0,0])
  out.append(end);outbound.append([0,0])
 if closed and out[0]==out[-1]:
  inbound[0]=inbound.pop();out.pop();outbound.pop()
 return {'i':inbound,'o':outbound,'v':out,'c':closed}
def val(x):return {'a':0,'k':x}
def eased(t,x):return dict(t=t,s=[x],i={'x':[.3],'y':[1]},o={'x':[.16],'y':[0]})
def layer(z,path,color):
 y=[0,1.3,2.5][z]; shift=[-1.5,0,1.5][z]; t=5+z*4
 return {'ddd':0,'ind':z+1,'ty':4,'nm':['Top layer','Middle layer','Bottom layer'][z],'sr':1,'ks':{'o':val(100),'r':val(0),'p':{'a':1,'k':[dict(t=0,s=[4,4,0],h=1),dict(t=t,s=[4,4,0],i={'x':.3,'y':1},o={'x':.16,'y':0}),dict(t=t+12,s=[4,4+shift,0],i={'x':.3,'y':1},o={'x':.16,'y':0}),dict(t=t+31,s=[4,4,0],h=1),dict(t=83,s=[4,4,0])]},'a':val([0,0,0]),'s':val([100,100,100])},'ao':0,'shapes':[{'ty':'sh','nm':'Original Lucide outline','ks':val(lottie_path(path))},{'ty':'st','nm':'Brand glyph ink','c':val([int(color[i:i+2],16)/255 for i in (0,2,4)]+[1]),'o':{'a':1,'k':[dict(t=0,s=[100],h=1),eased(t,100),eased(t+12,100-y*7),dict(t=t+31,s=[100],h=1),dict(t=83,s=[100])]},'w':val(1.75),'lc':2,'lj':2,'ml':4}],'ip':0,'op':84,'st':0,'bm':0}
folder=root/'icons/motion';folder.mkdir(exist_ok=True)
for theme,color in [('light','FFFFFF'),('dark','12251F')]:
 data={'v':'5.13.0','fr':60,'ip':0,'op':84,'w':32,'h':32,'nm':'Mikyal stacked layers loading, '+theme,'ddd':0,'assets':[],'layers':[layer(i,p,color) for i,p in enumerate(paths)],'markers':[]}
 f=folder/f'mikyal-loading-{theme}.json';f.write_text(json.dumps(data,separators=(',',':')));print(theme,f.stat().st_size)
