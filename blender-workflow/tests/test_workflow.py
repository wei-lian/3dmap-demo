import json
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch
import zlib

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import workflow as w


def png():
    def chunk(kind, payload):
        return struct.pack('>I', len(payload)) + kind + payload + struct.pack('>I', zlib.crc32(kind + payload) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(b'\0\xff\0\0\xff')) + chunk(b'IEND', b'')


class WorkflowTests(unittest.TestCase):
    def test_mascot_uses_only_the_guarded_fixed_sample(self):
        with patch.object(w, 'guarded', return_value=0) as guarded:
            with patch.object(sys, 'argv', ['workflow.py', 'campus-sample', '--mascot']):
                self.assertEqual(w.main(), 0)
            guarded.assert_called_once()
            args = guarded.call_args.args[0]
            self.assertEqual(args.command, 'campus-sample')
            self.assertTrue(args.mascot)
            self.assertIsNone(args.blend)
            self.assertIsNone(args.frames)

    def test_mascot_rejects_other_modes_scenes_and_frames(self):
        invalid = [['campus'], ['smoke'], ['preview', '--blend', 'scene.blend'],
                   ['campus-sample', '--frames', '1,2'], ['campus-sample', '--blend', 'scene.blend']]
        with patch.object(w, 'guarded') as guarded, patch.object(sys, 'stderr'):
            for options in invalid:
                with self.subTest(options=options), patch.object(sys, 'argv', ['workflow.py', *options, '--mascot']):
                    with self.assertRaises(SystemExit) as error:
                        w.main()
                    self.assertEqual(error.exception.code, 2)
            guarded.assert_not_called()

    def test_corrupt_frame_and_dependency_invalidation(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            frame, source, meta = root/'frame.png', root/'source.blend', root/'frame.json'
            frame.write_bytes(png())
            source.write_bytes(b'v1')
            sig = w.signature([source])
            meta.write_text(json.dumps({'signature': sig, 'sha256': w.signature([frame])}))
            self.assertTrue(w.frame_reusable(frame, meta, sig))
            source.write_bytes(b'v2')
            self.assertFalse(w.frame_reusable(frame, meta, w.signature([source])))
            frame.write_bytes(frame.read_bytes()[:-3])
            self.assertFalse(w.png_valid(frame))
            self.assertFalse(w.frame_reusable(frame, meta, sig))

    def test_lock_excludes_second_job_and_releases_on_failure(self):
        with tempfile.TemporaryDirectory() as folder:
            lock = Path(folder)/'task.lock'
            with self.assertRaises(RuntimeError):
                with w.TaskLock(lock):
                    with self.assertRaises(FileExistsError):
                        with w.TaskLock(lock):
                            pass
                    raise RuntimeError('task failed')
            self.assertFalse(lock.exists())
            with w.TaskLock(lock):
                pass

    def test_low_ram_and_disk_are_blocked(self):
        cfg = json.loads((w.ROOT/'config.json').read_text())
        with patch.object(w, 'memory', return_value={'available': int(.6*w.GIB)}):
            with self.assertRaisesRegex(RuntimeError, 'RAM'):
                w.preflight(cfg, True, .25, .1)
        with patch.object(w, 'memory', return_value={'available': 8*w.GIB}), patch.object(w.shutil, 'disk_usage', return_value=type('Disk', (), {'free': 10*w.GIB})()):
            with self.assertRaisesRegex(RuntimeError, 'disk'):
                w.preflight(cfg, False, 1, 1)

    def test_existing_blender_is_blocked(self):
        cfg = json.loads((w.ROOT/'config.json').read_text())
        with patch.object(w, 'memory', return_value={'available': 8*w.GIB}), patch.object(w, 'powershell', return_value={'Id': 123}):
            with self.assertRaisesRegex(RuntimeError, 'Another Blender'):
                w.preflight(cfg, False, 1, .1)

    def test_growth_is_warning_not_destructive_optimization(self):
        cfg = {'warning_limits': {'objects': 100}, 'growth_warning_ratio': 1.3}
        metrics = {'objects': 80}
        self.assertTrue(w.evaluate(metrics, {'objects': 50}, cfg))
        self.assertEqual(metrics, {'objects': 80})

    def test_runtime_ram_disk_cap_and_timeout(self):
        cfg = json.loads((w.ROOT/'config.json').read_text())
        normal = [8*w.GIB, w.GIB, 30*w.GIB, 1]
        for index, value, message in ((0, .1*w.GIB, 'system RAM'), (1, 5*w.GIB, 'budget exceeded'),
                                      (2, 5*w.GIB, 'disk reserve'), (3, 181, 'time budget')):
            args = normal.copy()
            args[index] = value
            with self.subTest(message=message), self.assertRaisesRegex(RuntimeError, message):
                w.runtime_guard(*args, cfg, 4*w.GIB, 180)

    def test_process_stops_before_lock_is_released(self):
        with tempfile.TemporaryDirectory() as folder:
            lock = Path(folder)/'task.lock'
            process = object()
            def stop(item):
                self.assertIs(item, process)
                self.assertTrue(lock.exists())
            with patch.object(w, 'stop_process', side_effect=stop):
                with w.TaskLock(lock) as guard:
                    guard.process = process
            self.assertFalse(lock.exists())

    def test_failed_process_termination_keeps_lock(self):
        with tempfile.TemporaryDirectory() as folder:
            lock = Path(folder)/'task.lock'
            with patch.object(w, 'stop_process', side_effect=RuntimeError('cannot stop')):
                with self.assertRaisesRegex(RuntimeError, 'cannot stop'):
                    with w.TaskLock(lock):
                        pass
            self.assertTrue(lock.exists())


if __name__ == '__main__':
    unittest.main()
