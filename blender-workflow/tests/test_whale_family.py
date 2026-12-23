"""Kinematic and generator invariants. Tests do not launch Blender or open a scene."""
import math
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import workflow
from whale_family import character
from whale_proportions import SIZES
from whale_pose import sample, fold, footprint, SIDES


class FamilyTests(unittest.TestCase):
    def test_only_one_known_form_on_guarded_path(self):
        with patch.object(workflow,'guarded',return_value=0) as guarded, patch.object(sys,'stderr'):
            for name in SIZES:
                with patch.object(sys,'argv',['workflow.py','campus-sample','--mascot','--form',name]):
                    self.assertEqual(workflow.main(),0)
                    self.assertEqual(guarded.call_args.args[0].form,name)
            for options in [['campus','--mascot','--form','adult'], ['campus-sample','--form','adult'],
                            ['campus-sample','--mascot','--form','../../x']]:
                with patch.object(sys,'argv',['workflow.py',*options]), self.assertRaises(SystemExit):
                    workflow.main()
            self.assertEqual(guarded.call_count,3)

    def test_fit_and_stride(self):
        for name,size in SIZES.items():
            parts=character(name)
            self.assertLess(sum(sum(len(face)-2 for face in p.faces) for p in parts.values()),125000)
            self.assertEqual({p.accessory for p in parts.values()},{'','star','bow'})
            for key,p in parts.items():
                self.assertTrue(p.points and len(p.points)==len(p.colors),key)
                self.assertTrue(p.parent in parts or key=='Hips')
            for motion in ['Idle','Walk','Wave','Run','Bow']:
                start,end=sample(motion,0.,name),sample(motion,1.,name)
                for k,(pos,angles) in start.items():
                    self.assertIn(k,parts)
                    self.assertLess(math.dist(angles,end[k][1]),1.e-7)
                    if pos:self.assertLess(math.dist(pos,end[k][0]),1.e-7)
            length=(size.hip-size.ankle)*.5*size.scale
            for clip in ('Walk','Run'):
                flight=0
                for i in range(120):
                    t=i/120
                    pose=sample(clip,t,name)
                    self.assertTrue(0<=fold(pose)<=1)
                    soles=[]
                    for s,side in SIDES:
                        a=pose['Thigh'+side][1][0]
                        b=a+pose['Shin'+side][1][0]
                        pitch=b+pose['Shoe'+side][1][0]
                        y=pose['Hips'][0][1]-length*(math.cos(a)+math.cos(b))
                        z=-length*(math.sin(a)+math.sin(b))
                        goal,height,roll=footprint(name,(t+(.5 if s>0 else 0))%1.,clip=='Run')
                        self.assertAlmostEqual(y,size.scale*height,places=6)
                        self.assertAlmostEqual(z,size.scale*goal,places=6)
                        self.assertAlmostEqual(pitch,roll,places=6)
                        soles.append(min(y+dy*math.cos(pitch)-dz*math.sin(pitch)
                                         for _,dy,dz in parts['Shoe'+side].points))
                    self.assertGreater(min(soles),-.001)
                    if min(soles)>.002:flight+=1
                self.assertEqual(flight>0,clip=='Run')
