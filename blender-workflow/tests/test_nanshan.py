"""Validate the editable shells against the same local plan as the two browser views."""
import json
import math
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

SCRIPTS = Path(__file__).resolve().parents[1] / 'scripts'
sys.path.insert(0, str(SCRIPTS))
from campus_mesh import Part
from nanshan_architecture import whole_campus


class CampusGeometry(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with TemporaryDirectory() as temp:
            output = Path(temp) / 'plan.json'
            subprocess.run(['node', str(SCRIPTS / 'campus_plan.mjs'), str(output)], check=True, timeout=60)
            cls.plan = json.loads(output.read_text(encoding='utf-8'))
        cls.meshes = {}

        def make(name):
            cls.meshes[name] = Part(name)
            return cls.meshes[name]

        whole_campus(make, cls.plan)

    def test_complete_shells_valid_surfaces(self):
        expected = {'shell_' + key for key in self.plan['centers']}
        expected.update(('academic', 'pavilions', 'residential', 'grounds', 'track', 'sports_center'))
        self.assertEqual(set(self.meshes), expected)
        for name, part in self.meshes.items():
            with self.subTest(part=name):
                self.assertGreater(len(part.vertices), 0)
                self.assertTrue(all(math.isfinite(x) for v in part.vertices for x in v))
                self.assertEqual(len(part.paint), len(part.polys))
                faces = {tuple(sorted(loop)) for loop in part.polys}
                self.assertEqual(len(faces), len(part.polys))
                self.assertTrue(all(len(loop) >= 3 for loop in faces))
                self.assertTrue(all(0 <= loop[0] and loop[-1] < len(part.vertices) for loop in faces))

    def test_entry_columns_and_clear_axis(self):
        data, hall = self.plan, self.meshes['shell_hall']
        x, z = data['centers']['hall']
        ox, oz = data['origin']
        cx, cz = data['gateArc']['center']
        u, floor = data['unit'], data['turf']
        low = []
        for dx, nz, y in hall.vertices:
            if y > floor + 9*u:
                continue
            a, b = (x+dx-ox)/u-cx, (z-nz-oz)/u-cz
            along, cross = (b-a)/math.sqrt(2), (-a-b)/math.sqrt(2)
            if along > 48 and abs(cross) < 23:
                low.append(cross)
        self.assertTrue(low)
        self.assertGreater(min(abs(p) for p in low), 2.75)
        self.assertTrue(any(abs(p) < 4 for p in low))
        self.assertIn('#312a26', hall.paint)
        self.assertTrue(any(c.startswith('accent:') for c in hall.paint))
        for tree in data['instances']:
            if tree['name'] not in ('grove','camphor','ginkgo','cedar'):
                continue
            a, b = (tree['x']-ox)/u-cx, (tree['z']-oz)/u-cz
            along, cross = (b-a)/math.sqrt(2), (-a-b)/math.sqrt(2)
            self.assertFalse(-22 < along < 33.5 and abs(cross) < 11.65, tree)
            self.assertFalse(33.5 < along < 70.5 and abs(cross) < 19.2, tree)
            self.assertFalse(along > 0 and 42.8 < math.hypot(a,b) < 50, tree)

    def test_courts_fit_their_raised_slabs(self):
        data = self.plan
        ox, oz = data['origin']
        u = data['unit']
        roofs = self.meshes['sports_center'].index
        self.assertEqual(len(data['pitches']), 8)
        for pitch in data['pitches']:
            x, z = (pitch['x']-ox)/u, (pitch['z']-oz)/u
            w, d = pitch['w']/u, pitch['d']/u
            self.assertEqual(w > d, pitch['game'] == 'basketball')
            slabs = [slab for slab in data['terraces'] if slab[4] == pitch['level']]
            for i in (-1, 1):
                for j in (-1, 1):
                    self.assertTrue(any(abs(x+i*w/2-a) <= width/2 and abs(z+j*d/2-b) <= depth/2
                                        for a,b,width,depth,h in slabs), pitch)
            for a,b,width,depth,h in slabs:
                corner = (ox+(a+width/2)*u, -oz-(b+depth/2)*u, data['turf']+h*u)
                self.assertIn(tuple(round(c,5) for c in corner), roofs)

    def test_trails_rise_and_meet_both_edges(self):
        data = self.plan
        points = self.meshes['grounds'].index
        self.assertEqual(len(data['trails']), 9)
        peak = 0
        for line in data['trails']:
            for row in line:
                self.assertEqual(len(row), 3)
                for x,y,z in row:
                    self.assertGreater(y, data['turf'])
                    self.assertIn((x, -z, y), points)
                    peak = max(peak,y)
        self.assertGreater(peak, 25)


if __name__ == '__main__':
    unittest.main()
