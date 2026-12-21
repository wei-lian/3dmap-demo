"""Small geometry regressions. No Blender or network required."""
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from campus_site import assemble
from campus_people import build_people
from campus_mesh import Part


class SiteTests(unittest.TestCase):
    def test_common_boundary_and_paint(self):
        def lot(x):
            return {'points': [(x, -1.45, 0), (x, -1.45, 5),
                               (x+6, -1.45, 5), (x+6, -1.45, 0)], 'tint': '#7b959e'}
        data = {
            'instances': [], 'students': [[{'position': (2, 1.87, 3), 'angle': 0, 'scale': 1}]],
            'portraitOut': (0, 0, 1), 'water': [], 'hills': [],
            'boundary': [(0, 0), (0, 10), (12, 10), (12, 0)],
            'roadWidth': 19, 'roadSurface': 1.725, 'streets': [((0, 0), (30, 0))],
            'surroundings': [{'name': 'lots', 'quads': [lot(0), lot(6)]}],
            'strips': [dict(x=6, y=1.734, z=0, w=4, h=0, d=.4, angle=0, color='#aaaabb')]
        }
        objects = {}
        def decor(part):
            item = SimpleNamespace(mesh=part, visible_shadow=True)
            objects[part.name] = item
            return item
        views = assemble(None, decor, lambda *args: None, data)
        self.assertEqual(views[-1][2][::2], (2, 3))
        self.assertAlmostEqual(views[-1][2][1], 6.05)
        lots = objects['lots'].mesh
        self.assertEqual(len(lots.polys), 10)
        for poly in lots.polys:
            self.assertFalse(all(lots.vertices[i][0] == 6 for i in poly))
        stripes = objects['Road markings']
        self.assertFalse(stripes.visible_shadow)
        self.assertEqual(len(stripes.mesh.polys), 1)
        self.assertAlmostEqual(max(v[2] for v in stripes.mesh.vertices), 1.734)

    def test_matching_student_geometry_preserves_outfits(self):
        parts = {}
        def make(name):
            parts[name] = Part(name)
            return parts[name]
        build_people(make)
        self.assertEqual(len(parts), 39)
        matches = 0
        seen = {}
        for name, model in parts.items():
            left = parts.get(name[:-1] + 'L') if name.endswith('R') else None
            if left and (model.vertices, model.polys, model.paint) == (left.vertices, left.polys, left.paint):
                continue
            geom = tuple(model.vertices), tuple(tuple(f) for f in model.polys)
            peers = seen.setdefault(geom, [])
            if peers:
                self.assertTrue(all(model.paint != earlier.paint for earlier in peers), name)
                matches += 1
            peers.append(model)
        self.assertGreater(matches, 0)


if __name__ == '__main__':
    unittest.main()
