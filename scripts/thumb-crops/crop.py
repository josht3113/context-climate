import json, os, sys
from PIL import Image, ImageDraw, ImageFont
REPO='/home/claude/context-climate/public/'
d=json.load(open('/home/claude/audit_cards.json'))
uniq={}
for c in d: uniq.setdefault(c['file'],c)
boxes=json.load(open('/home/claude/thumbs/boxes.json')) if os.path.exists('/home/claude/thumbs/boxes.json') else {}
ES_DEFAULT=[0.0,0.055,0.74,0.885]
def box_for(c,im):
    if c['slug'] in boxes: return boxes[c['slug']]
    w,h=im.size
    if c['page']=='es' and abs(w/h-1.59)<0.02: return ES_DEFAULT
    return [0,0,1,1]
def fit(im,b):
    W,H=im.size
    if 'pad' in b:
        x0,y0,x1,y1=[v*s for v,s in zip(b[:4],(W,H,W,H))]
        cr=im.crop((round(x0),round(y0),round(x1),round(y1))); w,h=cr.size
        col=cr.getpixel((2,2))
        cw,ch=(w,round(w/1.5)) if w/h>1.5 else (round(h*1.5),h)
        can=Image.new('RGB',(cw,ch),col); can.paste(cr,((cw-w)//2,(ch-h)//2)); return can
    x0,y0,x1,y1=b[:4]; ax,ay=(b[4],b[5]) if len(b)>=6 else (0.5,0.5)
    x0,y0,x1,y1=x0*W,y0*H,x1*W,y1*H; w,h=x1-x0,y1-y0
    if w/h>1.5: nw=h*1.5; x0=x0+(w-nw)*ax; x1=x0+nw
    else: nh=w/1.5; y0=y0+(h-nh)*ay; y1=y0+nh
    return im.crop((round(x0),round(y0),round(x1),round(y1)))
def run(only=None):
    res={}
    for f,c in uniq.items():
        if c['verdict']=='redo': continue
        if only and c['slug'] not in only: continue
        im=Image.open(REPO+f).convert('RGB'); b=box_for(c,im); cr=fit(im,b)
        res[c['slug']]=cr.size[0]
        cr.resize((900,600),Image.LANCZOS).save(f'/home/claude/thumbs/out/{c["slug"]}.webp',quality=82,method=6)
    return res
def sheets(slugs,tag):
    fnt=ImageFont.truetype(os.path.expanduser('~/.fonts/ZillaSlab-SemiBold.ttf'),15)
    per=24
    for k in range(0,len(slugs),per):
        sh=Image.new('RGB',(6*250,4*196),(30,35,32)); dr=ImageDraw.Draw(sh)
        for i,s in enumerate(slugs[k:k+per]):
            im=Image.open(f'/home/claude/thumbs/out/{s}.webp').resize((240,160)); x,y=(i%6)*250,(i//6)*196
            sh.paste(im,(x,y)); dr.text((x+2,y+163),s[:30],font=fnt,fill=(230,225,210))
        sh.save(f'/home/claude/thumbs/sheets/{tag}{k//per}.jpg',quality=85)
if __name__=='__main__':
    only=set(sys.argv[2:]) or None
    r=run(only); print(len(r),'done; min source width',min(r.values()) if r else None)
    order=[c['slug'] for c in uniq.values() if c['verdict']!='redo' and (not only or c['slug'] in only)]
    sheets(order, sys.argv[1] if len(sys.argv)>1 else 's')
