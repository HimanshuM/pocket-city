"""Resize the CC0 surface scans for local use. Requires Pillow."""
import hashlib, io, json, urllib.request
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[2]
out = root/'art'
out.mkdir(exist_ok=True)
items = []
for key, name, category, author in [
    ('bark_brown_02', 'Bark Brown 02', 'vegetation', 'Rob Tuytel'),
    ('rough_plaster_broken', 'Rough Plaster Broken', 'buildings', 'Rob Tuytel'),
    ('roof_tiles_14', 'Roof Tiles 14', 'buildings', 'Rob Tuytel'),
    ('rocky_trail', 'Rocky Trail', 'terrain', 'Amal Kumar'),
    ('forest_ground_05', 'Forest Ground 05', 'terrain', 'Charlotte Baglioni'),
    ('leafy_grass', 'Leafy Grass', 'terrain', 'Charlotte Baglioni'),
]:
    url = f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{key}/{key}_diff_1k.jpg'
    cache = Path('/tmp/city-surfaces')/(key+'.jpg')
    raw = cache.read_bytes() if cache.exists() else urllib.request.urlopen(url,timeout=60).read()
    image = Image.open(io.BytesIO(raw)).convert('RGB')
    image.thumbnail((768,768) if category in ('vegetation','terrain') else (512,512), Image.Resampling.LANCZOS)
    dest = out/(key+'.jpg')
    image.save(dest,quality=85,optimize=True)
    items.append(dict(id=key,original=name,source='https://polyhaven.com/a/'+key,download=url,
                      author=author,license='CC0-1.0',attribution='None required',category=category,
                      local=str(dest.relative_to(root)),modifications=f'Diffuse map resized to {image.width}px and JPEG optimized',
                      bytes=dest.stat().st_size,sha256=hashlib.sha256(dest.read_bytes()).hexdigest()))
(root/'docs/surface-assets.json').write_text(json.dumps(items,indent=2)+'\n')
