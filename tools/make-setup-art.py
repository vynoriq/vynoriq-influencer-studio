# Cuts the sheets drawn by make-setup-art.cjs into the files the installer loads.
import sys, json, os
from PIL import Image
src, out, res = sys.argv[1:]; W, H = 900, 540; crop = json.load(open(src + '/crop.json')); os.makedirs(out, exist_ok=True)
for z in (100, 125, 150, 175, 200, 225, 250, 300):
    k = z / 100
    for n in ('welcome', 'install', 'done'):
        i = Image.open(f'{src}/{n}-{z}.png').convert('RGB'); assert i.size == (round(W * k), round(H * k)), (n, z, i.size); i.save(f'{out}/{n}-{z}.jpg', quality=95, subsampling=0, optimize=True)
    b = Image.open(f'{src}/buttons-{z}.png').convert('RGB')
    for n, (x, y, w, h) in crop.items(): b.crop((round(x * k), round(y * k), round((x + w) * k), round((y + h) * k))).save(f'{out}/{n}-{z}.png', optimize=True)
# The uninstaller keeps the normal Windows pages: give it the same picture strip, at twice the size for sharp screens.
from PIL import ImageDraw
w = Image.open(f'{src}/welcome-300.png').convert('RGB'); s = Image.new('RGB', (328, 628), w.getpixel((30, 900))); ic = Image.open(os.path.join(res, 'icon.png')).convert('RGBA'); part = w.crop((1480, 300, 1480 + 984, 300 + 1240)).resize((328, 413), Image.LANCZOS)
s.paste(part, (0, 215)); m = Image.linear_gradient('L').resize((328, 60)); s.paste(Image.new('RGB', (328, 60), w.getpixel((30, 900))), (0, 215), Image.eval(m, lambda v: 255 - v)); k = ic.resize((120, 120), Image.LANCZOS); s.paste(k, (40, 50), k); s.save(os.path.join(res, 'uninstallerSidebar.bmp'))
print('done', len(os.listdir(out)))
