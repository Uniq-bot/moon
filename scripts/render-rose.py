"""Draw Petaltype's original rose texture from individually lit petal surfaces."""
from PIL import Image, ImageDraw, ImageFilter
import math
import random

N = 1000
R = random.Random(18)
image = Image.new("RGBA", (N, N))
pt = lambda x, y: (int(x + N / 2), int(y + N / 2))
def mix(a, b, t):
    return tuple(max(0, min(255, round(p+(q-p)*t))) for p,q in zip(a,b))
def pos(angle, radius, width, curl, t, v):
    spread = (math.sin(math.pi*t*.84)**.83) * (.92 + .12*math.cos(v*math.pi))
    x = width * v * spread
    y = radius*(.18+.82*t) - width*.22*v*v*t + curl*math.sin(v*6.2+t*4)*t**4
    return pt(x*math.cos(angle) + y*math.sin(angle), x*math.sin(angle) - y*math.cos(angle))

# Outer petals are a little irregular, deeper at the base, and rim-lit at their curled tips.
for ring, (count, radius) in enumerate([(10,385),(9,320),(9,265),(8,213),(7,169),(6,130),(6,99),(5,72),(4,48),(3,29)]):
    for i in range(count):
        angle = i * (math.tau/count) + ring*.57 + R.uniform(-.10,.10)
        r = radius * R.uniform(.92,1.07)
        w = radius * R.uniform(.39,.58)
        cr = radius * R.uniform(.035,.085)
        p = Image.new("RGBA",(N,N))
        brush = ImageDraw.Draw(p)
        dark = mix((49,3,18),(96,6,34),R.random())
        mid = mix((145,11,50),(204,30,88),R.random())
        rim = mix((235,63,113),(253,145,171),R.random())
        for row in range(40):
            t0 = row/40
            t1 = (row+1)/40
            for col in range(30):
                v0 = -1+col/15
                v1 = v0+1/15
                v = (v0+v1)/2
                k = .25+.70*math.sin(t1*1.53)**1.5
                side = math.sin(angle+.4)*.13+v*.09
                silk = math.sin(v*23 + 2*t1)*.029+math.sin(v*46 + t1*7)*.018
                color = mix(dark,mid,max(0,min(1,k+side+silk)))
                edge = max(0,(t1-.73)/.27)**1.7 * (.32+.55*math.sin((v+1)*1.4)**2)
                color = mix(color,rim,max(0,min(1,edge+silk+R.uniform(-.021,.021))))
                brush.polygon([pos(angle,r,w,cr,t0,v0),pos(angle,r,w,cr,t0,v1),
                               pos(angle,r,w,cr,t1,v1),pos(angle,r,w,cr,t1,v0)],fill=color+(255,))
        mask=p.getchannel("A").filter(ImageFilter.GaussianBlur(max(2,radius/37)))
        shadow=Image.new("RGBA",image.size,(40,0,13))
        # Keep ambient shadow inside existing petals, never in the transparent background.
        from PIL import ImageChops
        shadow.putalpha(ImageChops.multiply(mask.point(lambda v: v*62//255),image.getchannel("A")))
        image=Image.alpha_composite(Image.alpha_composite(image,shadow),p)
image.resize((720,720),Image.Resampling.LANCZOS).save("public/flowers/velvet-rose.webp",quality=91)
