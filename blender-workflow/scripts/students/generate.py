"""Batch-build fully clothed, independently skinned campus characters. Requires NumPy and Pillow."""
import argparse
import os
from pathlib import Path

os.environ['OPENBLAS_NUM_THREADS'] = '1'
os.environ['OMP_NUM_THREADS'] = '1'
import numpy as np
from PIL import Image
from sources import Library, prepare
from profiles import PROFILES, CLOTHING
from rig import Rig
from fit import comb, hide_undersleeve, shape_brows, lapel_clearance
from expression import expression
from glb import Kit
from accessories import make_accessories
from lanyard import make_pass
from tailoring import exposed_skin, clothing, hair, detail, encode
from textiles import weave

ROOT = Path(__file__).resolve().parents[2]


def build(lib, person, destination):
    base = lib.body(person)
    rig = Rig(person, lib, base)
    kit = Kit(rig)
    garments = {style: lib.part(name, base) for style, name in CLOTHING.items()}
    shoes = rig.pose(rig.shoes)
    hairdo = rig.pose(lib.part(person.hair, base), 'head')
    comb(hairdo, rig)
    brows = 'eyebrow%03d' % person.brow
    eyes = rig.pose(lib.part('high-poly', base), 'head')
    brow = rig.pose(lib.part(brows, base), 'head')
    shape_brows(brow,rig)
    lashes = rig.pose(lib.part('eyelashes01', base), 'head')

    # Split into one common surface and only the cuffs/forearms/neck required for each style.
    upper_body = (base.xyz[:, 1] > 0.) & ((base.xyz[:, 1] > rig.joints['neck01'][1] / rig.scale
                  + rig.origin[1] - 1.55) | (np.abs(base.xyz[:, 0]) > 1.8))
    # Fingers can be below the pelvis in the source pose. Retain their full topology for both hands.
    hand_bones = [i for name, i in rig.index.items() if name.startswith(('wrist', 'finger'))]
    upper_body |= base.influence[:, hand_bones].sum(1) > 0
    faces = base.triangles
    combos = np.zeros(len(faces), int)
    for i, garment in enumerate(garments.values()):
        show = (upper_body & ~garment.hide)[faces[:, :, 0]].any(1)
        combos[show] |= 1 << i
    base = rig.pose(base)
    expression(base,rig)
    hide_undersleeve(base, combos, rig)
    skin_atlas = exposed_skin(lib, base, faces[combos != 0], person, rig)
    skin = kit.material('Complexion', skin_atlas, rough=.64)
    normals = base.vertex_normals()
    for combo in np.unique(combos):
        if not combo:
            continue
        styles = [k for i, k in enumerate(garments) if combo & (1 << i)]
        kit.surface('Skin' + str(combo), base, skin, triangles=faces[combos == combo],
                    uniform=' '.join(styles) if len(styles) < len(garments) else '', normals=normals)
    kit.surface('Iris', eyes, kit.material('Eyes', detail(lib, 'brown', 512), rough=.22, alpha=.45))
    kit.surface('Brows', brow, kit.material('Brows', detail(lib, brows, 512), alpha=.196, double=True))
    kit.surface('Lashes', lashes, kit.material('Lashes', detail(lib, 'eyelashes01', 256), alpha=.4, double=True))
    kit.surface('Hair', hairdo, kit.material('Hair', hair(lib, person), rough=.68, alpha=.32, double=True))
    trainers = lib.image('shoes05').resize((512, 512), Image.Resampling.LANCZOS)
    kit.surface('Trainers', shoes, kit.material('Trainers', encode(trainers), double=True))
    for name, garment in garments.items():
        garment=rig.pose(garment)
        if name=='coat':lapel_clearance(garment,rig)
        textile=kit.material('Fabric_'+name,clothing(lib,name,person,garment),double=True,
                             rough={'tee':.83,'knit':.712,'coat':.775}[name])
        kit.thread(textile,name,encode(weave(name),quality=94))
        kit.surface('Clothing_'+name,garment,textile,uniform=name)
    make_accessories(kit, rig, hairdo)
    make_pass(kit,rig,garments)
    kit.write(destination / (person.key + '.glb'))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=ROOT / 'caches' / 'student-hm08')
    parser.add_argument('--out', type=Path, default=ROOT.parent / 'src/views/campus/assets/students')
    parser.add_argument('--fetch', action='store_true', help='Download missing pinned CC0 data only')
    parser.add_argument('--only', nargs='+', choices=[p.key for p in PROFILES])
    args = parser.parse_args()
    prepare(args.source, args.fetch)
    args.out.mkdir(parents=True, exist_ok=True)
    library = Library(args.source)
    for student in PROFILES:
        if not args.only or student.key in args.only:
            build(library, student, args.out)
