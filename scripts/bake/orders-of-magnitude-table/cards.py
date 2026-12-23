from PIL import Image, ImageDraw, ImageFont
import os
W,H=378,528
F='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
F2='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
SU={'S':'\u2660','H':'\u2665','D':'\u2666','C':'\u2663'}
PIPS={1:[(.5,.5)],2:[(.5,.2),(.5,.8)],3:[(.5,.2),(.5,.5),(.5,.8)],4:[(.3,.2),(.7,.2),(.3,.8),(.7,.8)],
5:[(.3,.2),(.7,.2),(.5,.5),(.3,.8),(.7,.8)],6:[(.3,.2),(.7,.2),(.3,.5),(.7,.5),(.3,.8),(.7,.8)],
7:[(.3,.2),(.7,.2),(.5,.35),(.3,.5),(.7,.5),(.3,.8),(.7,.8)],8:[(.3,.2),(.7,.2),(.5,.35),(.3,.5),(.7,.5),(.5,.65),(.3,.8),(.7,.8)],
9:[(.3,.2),(.7,.2),(.3,.4),(.7,.4),(.5,.5),(.3,.6),(.7,.6),(.3,.8),(.7,.8)],10:[(.3,.2),(.7,.2),(.5,.3),(.3,.4),(.7,.4),(.3,.6),(.7,.6),(.5,.7),(.3,.8),(.7,.8)]}
def face(rank,suit,path):
    im=Image.new('RGB',(W,H),(248,246,240)); d=ImageDraw.Draw(im)
    col=(196,30,38) if suit in 'HD' else (22,22,26)
    rk={1:'A',11:'J',12:'Q',13:'K'}.get(rank,str(rank))
    fr=ImageFont.truetype(F,58); fs=ImageFont.truetype(F2,50)
    def corner(img):
        dd=ImageDraw.Draw(img); dd.text((40,46),rk,font=fr,fill=col,anchor='mm'); dd.text((40,100),SU[suit],font=fs,fill=col,anchor='mm')
    corner(im); im=im.rotate(180); corner(im); im=im.rotate(180); d=ImageDraw.Draw(im)
    if rank<=10:
        fp=ImageFont.truetype(F2,96 if rank>1 else 190)
        for (x,y) in PIPS[rank]:
            d.text((W*(0.5+(x-0.5)*0.95),H*(0.5+(y-0.5)*0.92)),SU[suit],font=fp,fill=col,anchor='mm')
    else:
        d.rounded_rectangle((86,74,W-86,H-74),14,outline=col,width=4)
        d.text((W/2,H/2-50),rk,font=ImageFont.truetype(F,170),fill=col,anchor='mm')
        d.text((W/2,H/2+100),SU[suit],font=ImageFont.truetype(F2,120),fill=col,anchor='mm')
    im.save(path)
def back(path):
    im=Image.new('RGB',(W,H),(248,246,240)); d=ImageDraw.Draw(im)
    d.rounded_rectangle((22,22,W-22,H-22),10,fill=(30,66,140))
    for i in range(-20,40):
        d.line((22+i*26,22,22+i*26+H,22+H),fill=(120,150,205),width=3)
        d.line((22+i*26,22,22+i*26-H,22+H),fill=(120,150,205),width=3)
    d.rounded_rectangle((22,22,W-22,H-22),10,outline=(248,246,240),width=6)
    d.rectangle((0,0,W,21),fill=(248,246,240)); d.rectangle((0,H-21,W,H),fill=(248,246,240)); d.rectangle((0,0,21,H),fill=(248,246,240)); d.rectangle((W-21,0,W,H),fill=(248,246,240))
    d.ellipse((W/2-52,H/2-52,W/2+52,H/2+52),fill=(248,246,240)); d.ellipse((W/2-40,H/2-40,W/2+40,H/2+40),fill=(30,66,140))
    im.save(path)
def make_all(dirp):
    os.makedirs(dirp,exist_ok=True)
    back(dirp+'/back.png')
    for s in 'SHDC':
        for r in range(1,14): face(r,s,f'{dirp}/{r}{s}.png')
if __name__=='__main__':
    make_all('/home/claude/oom/cards')
    ims=[Image.open(f'/home/claude/oom/cards/{n}.png') for n in ('back','7H','QS','10C','1D')]
    w=Image.new('RGB',(W*5,H)); [w.paste(im,(W*i,0)) for i,im in enumerate(ims)]; w.save('/home/claude/oom/cards_prev.png')
