"""Guard rails and consistency of the four-stage illustrated guide. No Blender process."""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import workflow
from blue_guide.design import inspect,model
from blue_guide.costume import digit
from blue_guide.pattern import UNIT,WRIST,SHOULDER,ELBOW


class GuideTests(unittest.TestCase):
    def test_guarded_stages_are_exclusive(self):
        with patch.object(workflow,'guarded',return_value=0) as guarded,patch.object(sys,'stderr'):
            for stage in ('clay','paint','rig'):
                with patch.object(sys,'argv',['workflow.py','campus-sample','--mascot','--study',stage]):
                    self.assertEqual(workflow.main(),0)
                    self.assertEqual(guarded.call_args.args[0].study,stage)
            for opts in ['campus --mascot --study rig','campus-sample --study paint',
                         'campus-sample --mascot --study clay --form child',
                         'campus-sample --mascot --study rig --blend scenes/smoke_v001.blend',
                         'campus-sample --mascot --study rig --frames 1',
                         'campus-sample --mascot --study ../avatar','preview --mascot --study rig']:
                with patch.object(sys,'argv',['workflow.py',*opts.split()]),self.assertRaises(SystemExit):
                    workflow.main()
            self.assertEqual(guarded.call_count,3)

    def test_closed_parts_and_a_pose(self):
        parts=model()
        vertices=inspect(parts)
        self.assertEqual(len(vertices),61)
        self.assertLess(sum(len(f)-2 for piece in parts.values() for f in piece.faces),125000)
        self.assertEqual(sum(vertices.values()),61331)
        self.assertAlmostEqual(max(p[1] for v in parts.values() for p in v.points)*UNIT,1.097,places=3)
        self.assertEqual(parts['Glasses'].bind,'head')
        self.assertEqual(parts['Box pleats'].bind,'skirt')
        self.assertGreater(SHOULDER[1],ELBOW[1])
        self.assertGreater(ELBOW[1],WRIST[1])
        for side in ('L','R'):
            self.assertAlmostEqual(min(v[1] for v in parts['Shoe.'+side].points),0)
            for i,name in enumerate(('thumb','f_index','f_middle','f_ring','f_pinky')):
                self.assertIn(name+'.'+side,vertices)
                for (x,y,z,w),other in zip(digit(1,i),digit(-1,i)):
                    self.assertEqual((-x,y,z,w),other)

    def test_expression_overlays_are_isolated(self):
        neutral=model()
        for mood in ('neutral','shut','happy','open'):
            overlay=model(mood,face_only=True)
            inspect(overlay)
            self.assertEqual({p.group for p in overlay.values()},{'02 Expression'})
            self.assertTrue(all(k not in overlay for k in ('Crown','Glasses','Face','Bangs','Blouse')))
            if mood=='neutral':
                for key,part in overlay.items():self.assertEqual(part.points,neutral[key].points)
