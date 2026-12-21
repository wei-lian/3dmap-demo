"""Register in a Blender editing session to audit every save without blocking preservation."""
from pathlib import Path
import sys
import time
import bpy
from bpy.app.handlers import persistent

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blender_task import audit
from workflow import write_json, evaluate
import json

_root = Path(__file__).resolve().parents[1]


@persistent
def on_save(_):
    try:
        report = audit(_root)
        previous = _root / 'reports/save-latest.json'
        old = json.loads(previous.read_text(encoding='utf-8')) if previous.exists() else {}
        config = json.loads((_root / 'config.json').read_text(encoding='utf-8'))
        if old.get('source') == bpy.data.filepath:
            report['warnings'] += evaluate(report['metrics'], old.get('metrics'), config)
        report['source'] = bpy.data.filepath
        report['timestamp'] = time.time()
        write_json(previous, report)
        print('SAVE AUDIT:', len(report['errors']), 'errors,', len(report['warnings']), 'warnings')
    except Exception as exc:
        write_json(_root / 'reports/save-audit-error.json', {'error': str(exc), 'timestamp': time.time()})
        print('SAVE AUDIT FAILED:', exc)


def register(root=None):
    global _root
    if root:
        _root = Path(root)
    # Module reloads must not duplicate handlers.
    for handler in list(bpy.app.handlers.save_post):
        if getattr(handler, '__module__', '') == __name__ and getattr(handler, '__name__', '') == 'on_save':
            bpy.app.handlers.save_post.remove(handler)
    bpy.app.handlers.save_post.append(on_save)


def unregister():
    if on_save in bpy.app.handlers.save_post:
        bpy.app.handlers.save_post.remove(on_save)


if __name__ == '__main__':
    register()
