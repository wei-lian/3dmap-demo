import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'artifacts/shaoxing/deps'))
import vectors
from shapely.geometry import LineString, box


class SurfaceRoadTests(unittest.TestCase):
    def test_tunnels_and_negative_layers_are_not_surface_roads(self):
        self.assertTrue(vectors.underground({'brunnel': 'tunnel'}))
        self.assertTrue(vectors.underground({'layer': -2}))
        self.assertFalse(vectors.underground({'brunnel': 'bridge', 'layer': 1}))
        self.assertFalse(vectors.underground({}))

    def test_unmarked_name_is_clipped_by_tunnel_geometry(self):
        line = LineString([(-10, 0), (10, 0)])
        mask = box(-2, -2, 2, 2)
        with patch.object(vectors, 'metric', return_value=line):
            result = vectors.surface_shape((14, 0, 0), {'properties': {}, 'geometry': {}}, 'transportation_name', mask)
        self.assertEqual(result.length, 16)


if __name__ == '__main__':
    unittest.main()
