"""Windows, standard library only. One guarded Blender process; no automatic deletion."""
import argparse
import ctypes
from ctypes import wintypes
import hashlib
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import time
import zlib

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ROOT = Path(__file__).resolve().parents[1]
GIB = 1024 ** 3


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + '.tmp')
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding='utf-8')
    tmp.replace(path)


def memory():
    class Status(ctypes.Structure):
        _fields_ = [('length', wintypes.DWORD), ('load', wintypes.DWORD)] + [
            (x, ctypes.c_ulonglong) for x in
            ('total', 'available', 'page_total', 'page_free', 'virtual_total', 'virtual_free', 'extended')]
    s = Status()
    s.length = ctypes.sizeof(s)
    if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(s)):
        raise ctypes.WinError()
    return {'total': s.total, 'available': s.available}


def rss(pid):
    class Counters(ctypes.Structure):
        _fields_ = [('cb', wintypes.DWORD), ('faults', wintypes.DWORD)] + [
            (x, ctypes.c_size_t) for x in ('peak', 'working', 'pool_peak', 'pool', 'nonpool_peak',
                                         'nonpool', 'pagefile', 'pagefile_peak', 'private')]
    kernel = ctypes.windll.kernel32
    kernel.OpenProcess.restype = wintypes.HANDLE
    kernel.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    ctypes.windll.psapi.GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.c_void_p, wintypes.DWORD]
    handle = kernel.OpenProcess(0x410, False, pid)
    if not handle:
        return 0
    try:
        c = Counters()
        c.cb = ctypes.sizeof(c)
        if ctypes.windll.psapi.GetProcessMemoryInfo(handle, ctypes.byref(c), c.cb):
            return c.working
        return 0
    finally:
        kernel.CloseHandle(handle)


def powershell(code, timeout=20):
    try:
        code = '[Console]::OutputEncoding=[Text.Encoding]::UTF8\n' + code
        r = subprocess.run(['powershell', '-NoProfile', '-Command', code], capture_output=True,
                           encoding='utf-8', errors='replace', timeout=timeout)
        if r.returncode:
            return {'unavailable': r.stderr[-1000:]}
        return json.loads(r.stdout.lstrip('\ufeff')) if r.stdout.strip() else None
    except (subprocess.TimeoutExpired, ValueError) as e:
        return {'unavailable': str(e)}


def gpu_sample():
    # Windows counts shared and dedicated allocations separately. Not a VRAM capacity query.
    return powershell("Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory "
                      "-ErrorAction Stop | Select-Object Name,DedicatedUsage,SharedUsage | ConvertTo-Json -Compress", 8)


def detect():
    hw = powershell("[Console]::OutputEncoding=[Text.Encoding]::UTF8\n"
                     "$o = @{cpu=(Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors);"
                     "gpu=(Get-CimInstance Win32_VideoController | Select-Object Name,AdapterRAM,DriverVersion);"
                     "os=(Get-CimInstance Win32_OperatingSystem | Select-Object Caption,Version);"
                     "disks=(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Select-Object DeviceID,Size,FreeSpace)}\n"
                     "$o | ConvertTo-Json -Depth 5 -Compress")
    config = json.loads((ROOT / 'config.json').read_text(encoding='utf-8'))
    version = subprocess.run([config['blender'], '--version'], capture_output=True, text=True, timeout=15)
    report = {'timestamp': time.time(), 'hardware': hw, 'ram_bytes': memory(),
              'project_disk': shutil.disk_usage(ROOT)._asdict(), 'blender_version': version.stdout.splitlines()[0],
              'gpu_memory': gpu_sample(), 'gpu_note': 'WMI AdapterRAM is driver-reported, not usable VRAM. UHD 630 shares system RAM; unknown counters stay unknown.'}
    write_json(ROOT / 'reports/environment.json', report)
    print(json.dumps(report, ensure_ascii=False, indent=2))


def png_valid(path):
    """Validate all chunk CRCs and decompress pixels, rather than trusting filename/size."""
    try:
        data = path.read_bytes()
        if data[:8] != b'\x89PNG\r\n\x1a\n':
            return False
        pos, chunks, dimensions = 8, [], None
        while pos < len(data):
            length = struct.unpack('>I', data[pos:pos + 4])[0]
            kind = data[pos + 4:pos + 8]
            payload = data[pos + 8:pos + 8 + length]
            crc = struct.unpack('>I', data[pos + 8 + length:pos + 12 + length])[0]
            if zlib.crc32(kind + payload) & 0xffffffff != crc:
                return False
            pos += 12 + length
            if kind == b'IHDR':
                dimensions = struct.unpack('>IIBBBBB', payload)
            elif kind == b'IDAT':
                chunks.append(payload)
            elif kind == b'IEND':
                if not dimensions or not chunks:
                    return False
                w, h, bits, color, _, _, interlace = dimensions
                if color not in (2, 6) or bits not in (8, 16) or interlace != 0:
                    return False
                channels = 3 if color == 2 else 4
                decoded = zlib.decompress(b''.join(chunks))
                return len(decoded) == h * (1 + w * channels * bits // 8)
        return False
    except (OSError, ValueError, struct.error, zlib.error):
        return False


def signature(paths):
    h = hashlib.sha256()
    for path in sorted(set(Path(p).resolve() for p in paths)):
        h.update(str(path).encode())
        with path.open('rb') as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                h.update(chunk)
    return h.hexdigest()


def frame_reusable(path, sidecar, sig):
    try:
        meta = json.loads(sidecar.read_text(encoding='utf-8'))
        return meta['signature'] == sig and meta['sha256'] == signature([path]) and png_valid(path)
    except (OSError, ValueError, KeyError):
        return False


def evaluate(metrics, previous, cfg):
    warnings = []
    for key, limit in cfg['warning_limits'].items():
        value = metrics.get(key, 0)
        if value > limit:
            warnings.append(f'{key}: {value} > budget {limit}')
        old = (previous or {}).get(key, 0)
        if old > 0 and value > old * cfg['growth_warning_ratio']:
            warnings.append(f'{key}: grew from {old} to {value}')
    return warnings


class TaskLock:
    def __init__(self, path):
        self.path = path
        self.process = None
    def __enter__(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        # Never auto-break a stale lock: operator verifies PID/start time first.
        self.fd = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        os.write(self.fd, json.dumps({'pid': os.getpid(), 'started': time.time()}).encode())
        return self
    def __exit__(self, *args):
        try:
            stop_process(self.process)
        finally:
            os.close(self.fd)
        # If termination itself failed, leave the lock for verified recovery.
        self.path.unlink()


def stop_process(process):
    if process and process.poll() is None:
        subprocess.run(['taskkill', '/PID', str(process.pid), '/T', '/F'], capture_output=True, timeout=10)
        if process.poll() is None:
            process.kill()
        process.wait(timeout=10)


def process_snapshot():
    class Entry(ctypes.Structure):
        _fields_ = [('size', wintypes.DWORD), ('usage', wintypes.DWORD), ('pid', wintypes.DWORD),
                    ('heap', ctypes.c_size_t), ('module', wintypes.DWORD), ('threads', wintypes.DWORD),
                    ('parent', wintypes.DWORD), ('priority', wintypes.LONG), ('flags', wintypes.DWORD),
                    ('exe', wintypes.WCHAR * 260)]
    k = ctypes.windll.kernel32
    k.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
    k.Process32FirstW.argtypes = [wintypes.HANDLE, ctypes.POINTER(Entry)]
    k.Process32NextW.argtypes = [wintypes.HANDLE, ctypes.POINTER(Entry)]
    k.CloseHandle.argtypes = [wintypes.HANDLE]
    handle = k.CreateToolhelp32Snapshot(2, 0)
    if handle == ctypes.c_void_p(-1).value:
        raise ctypes.WinError()
    try:
        entry = Entry()
        entry.size = ctypes.sizeof(entry)
        ok = k.Process32FirstW(handle, ctypes.byref(entry))
        rows = []
        while ok:
            rows.append((entry.pid, entry.parent, entry.exe.lower()))
            ok = k.Process32NextW(handle, ctypes.byref(entry))
        return rows
    finally:
        k.CloseHandle(handle)


def preflight(cfg, smoke, estimated_ram_gib, estimated_disk_gib):
    free_ram = memory()['available'] / GIB
    floor = cfg['smoke_min_free_ram_gib' if smoke else 'normal_min_free_ram_gib']
    need = max(floor, estimated_ram_gib + cfg['emergency_free_ram_gib'])
    if free_ram < need:
        raise RuntimeError(f'Insufficient available RAM: {free_ram:.2f} GiB, need {need:.2f} GiB')
    free_disk = shutil.disk_usage(ROOT).free / GIB
    if free_disk < cfg['disk_reserve_gib'] + estimated_disk_gib:
        raise RuntimeError(f'Insufficient disk: {free_disk:.2f} GiB')
    other = powershell("@(Get-CimInstance Win32_Process -Filter \"Name='blender.exe'\" | Select-Object @{n='Id';e={$_.ProcessId}},CommandLine) | ConvertTo-Json -Compress", 5)
    if isinstance(other, dict) and 'unavailable' in other:
        raise RuntimeError('Cannot verify heavy task concurrency: ' + str(other))
    idle = []
    for entry in (other if isinstance(other, list) else [other] if other else []):
        command = entry.get('CommandLine', '')
        if not command or '--background' in command or ' -b ' in command:
            raise RuntimeError('Another Blender task is active; finish it before this guarded task.')
        pid = entry['Id']
        before = cpu_seconds(pid)
        time.sleep(1)
        after = cpu_seconds(pid)
        if before is None or after is None or after - before > .15:
            raise RuntimeError('Another Blender GUI is busy; wait until idle before this guarded task.')
        idle.append({'pid': pid, 'cpu': after, 'sample_time': time.perf_counter()})
    return idle


def cpu_seconds(pid):
    kernel = ctypes.windll.kernel32
    kernel.OpenProcess.restype = wintypes.HANDLE
    kernel.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    kernel.CloseHandle.argtypes = [wintypes.HANDLE]
    kernel.GetProcessTimes.argtypes = [wintypes.HANDLE] + [ctypes.c_void_p] * 4
    handle = kernel.OpenProcess(0x1000, False, pid)
    if not handle:
        return None
    try:
        values = [ctypes.c_ulonglong() for _ in range(4)]
        if kernel.GetProcessTimes(handle, *(ctypes.byref(v) for v in values)):
            return (values[2].value + values[3].value) / 1e7
        return None
    finally:
        kernel.CloseHandle(handle)


def runtime_guard(available, used, free_disk, elapsed, cfg, cap, timeout):
    if available < cfg['emergency_free_ram_gib'] * GIB:
        raise RuntimeError('Emergency stop: low system RAM')
    if used > cap:
        raise RuntimeError('Emergency stop: Blender RAM budget exceeded')
    if free_disk < cfg['disk_reserve_gib'] * GIB:
        raise RuntimeError('Emergency stop: disk reserve reached')
    if elapsed > timeout:
        raise RuntimeError('Emergency stop: task time budget exceeded')


def guarded(args):
    cfg = json.loads((ROOT / 'config.json').read_text(encoding='utf-8'))
    # These fixed generators only make a bounded, low-poly asset kit with small stills.
    # They cannot load arbitrary user scenes or start an animation render.
    campus = args.command in ('campus-sample', 'campus')
    mascot = campus and args.command == 'campus-sample' and getattr(args,'mascot',False)
    study = getattr(args, 'study', None) if mascot else None
    smoke = args.command == 'smoke' or campus
    if args.command == 'shaoxing':
        args.estimate_ram = max(args.estimate_ram, 2.5)
        args.estimate_disk = max(args.estimate_disk, .65)
        args.timeout = min(args.timeout, cfg['timeout_seconds'])
    if campus:
        args.estimate_ram = max(args.estimate_ram, 1.22 if study else .78 if mascot else .84 if args.command == 'campus-sample' else 1.17)
        args.timeout = min(args.timeout, cfg['timeout_seconds'])
    run = ROOT / 'reports/runs' / time.strftime('%Y%m%d-%H%M%S')
    run.mkdir(parents=True, exist_ok=False)
    summary = {'status': 'preflight', 'run': str(run), 'memory_measurement': 'Blender process working set sampled at 0.25s; brief peaks may be missed',
               'gpu_memory_start': gpu_sample()}
    process = None
    started = time.perf_counter()
    try:
        # Global per-user lock coordinates all initialized projects using this workflow.
        lock = Path.home() / '.codex/blender-heavy.lock'
        with TaskLock(lock) as task_lock:
            idle = preflight(cfg, smoke, args.estimate_ram, args.estimate_disk)
            summary['idle_gui_pids'] = [item['pid'] for item in idle]
            if campus and not mascot:
                subprocess.run(['node', str(ROOT / 'scripts/campus_plan.mjs'), str(run / 'plan.json'), args.command],
                               check=True, timeout=15)
            command = [cfg['blender'], '--background', '--factory-startup', '--disable-autoexec',
                       '--threads', str(cfg['threads']), '--python-exit-code', '17',
                       '--python', str(ROOT / 'scripts' / ('campus_build.py' if campus else 'blender_task.py')), '--',
                       '--root', str(ROOT), '--run', str(run), '--mode', args.command]
            if mascot:
                command += ['--mascot']
                command += ['--study', study] if study else ['--form', args.form or 'child']
            if args.blend:
                command += ['--blend', str(Path(args.blend).resolve())]
            if args.frames:
                command += ['--frames', args.frames]
            summary['command'] = command
            summary['peak_rss_bytes'] = 0
            summary['minimum_available_ram_bytes'] = memory()['available']
            cap = cfg['smoke_process_limit_gib' if smoke else 'process_limit_gib'] * GIB
            # CPU Cycles selected for this device; no NVIDIA VRAM assumptions.
            with (run / 'blender.log').open('w', encoding='utf-8') as log:
                process = subprocess.Popen(command, stdout=log, stderr=subprocess.STDOUT)
                task_lock.process = process
                known_blender = {item['pid'] for item in idle} | {process.pid}
                while process.poll() is None:
                    available = memory()['available']
                    rows = process_snapshot()
                    if any(name == 'blender.exe' and pid not in known_blender for pid, _, name in rows):
                        raise RuntimeError('Emergency stop: another Blender instance started')
                    descendants = {process.pid}
                    for _ in range(len(rows)):
                        children = {pid for pid, parent, _ in rows if parent in descendants}
                        if children <= descendants:
                            break
                        descendants.update(children)
                    used = sum(rss(pid) for pid in descendants)
                    summary['peak_rss_bytes'] = max(used, summary['peak_rss_bytes'])
                    summary['minimum_available_ram_bytes'] = min(available, summary['minimum_available_ram_bytes'])
                    runtime_guard(available, used, shutil.disk_usage(ROOT).free,
                                  time.perf_counter() - started, cfg, cap, args.timeout)
                    for item in idle:
                        elapsed = time.perf_counter() - item['sample_time']
                        if elapsed >= 1:
                            cpu = cpu_seconds(item['pid'])
                            if cpu is not None and cpu - item['cpu'] > elapsed * .4:
                                raise RuntimeError('Emergency stop: existing Blender GUI became busy')
                            item.update(cpu=cpu or 0, sample_time=time.perf_counter())
                    time.sleep(0.25)
                if process.returncode:
                    raise RuntimeError(f'Blender failed: exit {process.returncode}; see {run / "blender.log"}')
            audit = json.loads((run / 'audit.json').read_text(encoding='utf-8'))
            identity = 'campus-whale' if mascot else 'nanshan' if campus else audit['source']
            if study:
                identity = 'blue-guide-' + study
            elif mascot and args.form in ('student', 'adult'):
                identity += '-' + args.form
            source_key = hashlib.sha256((identity + args.command).encode()).hexdigest()[:16]
            previous_path = ROOT / 'reports/baselines' / (source_key + '.json')
            previous = json.loads(previous_path.read_text(encoding='utf-8')) if previous_path.exists() else None
            audit['warnings'] += evaluate(audit['metrics'], (previous or {}).get('metrics'), cfg)
            write_json(run / 'audit.json', audit)
            if audit['errors']:
                raise RuntimeError('Audit blocked: ' + '; '.join(audit['errors']))
            write_json(previous_path, audit)
            write_json(ROOT / 'reports/latest-audit.json', audit)
            summary['status'] = 'passed_with_warnings' if audit['warnings'] else 'passed'
            summary['warnings'] = audit['warnings']
    except Exception as exc:
        summary['status'] = 'blocked_or_failed'
        summary['error'] = str(exc)
    finally:
        stop_process(process)
        summary['wall_seconds'] = time.perf_counter() - started
        summary['gpu_memory_end'] = gpu_sample()
        write_json(run / 'summary.json', summary)
        print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0 if summary['status'].startswith('passed') else 1


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=['detect', 'smoke', 'check', 'preview', 'campus-sample', 'campus', 'shaoxing'])
    parser.add_argument('--blend')
    parser.add_argument('--mascot', action='store_true', help='bounded campus guide study only (campus-sample)')
    parser.add_argument('--form', choices=('child','student','adult'), help='one built-in mascot only')
    parser.add_argument('--study', choices=('clay','paint','rig'), help='one stage of the fixed blue guide character')
    parser.add_argument('--frames', help='explicit preview frames, e.g. 1,2,3; max 12 per invocation')
    parser.add_argument('--estimate-ram', type=float, default=0.25, help='incremental peak GiB from a measured sample')
    parser.add_argument('--estimate-disk', type=float, default=0.1, help='additional peak output/cache GiB')
    parser.add_argument('--timeout', type=int, default=180, help='bounded preview/check time budget')
    args = parser.parse_args()
    if args.command == 'shaoxing' and (args.blend or args.frames):
        parser.error('shaoxing builds only the prepared atlas, use preview separately')
    if args.study and (args.form or not args.mascot):
        parser.error('--study requires campus-sample --mascot without --form')
    if args.form and not args.mascot:
        parser.error('--form requires --mascot')
    if args.mascot and (args.command != 'campus-sample' or args.blend or args.frames):
        parser.error('--mascot accepts only the fixed campus-sample generator, no blend or frame arguments')
    if args.estimate_ram < 0 or args.estimate_disk < 0 or args.timeout < 1:
        parser.error('estimates must be nonnegative and timeout positive')
    if args.command in ('check', 'preview') and not args.blend:
        parser.error('--blend is required')
    if args.command == 'detect':
        detect()
        return 0
    return guarded(args)


if __name__ == '__main__':
    sys.exit(main())
