"""把已经构建的绍兴放映版复制到新目录并校验 ZIP。仅打包时需要 Python 3.9+。"""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "artifacts" / "shaoxing"
TITLE = "绍兴城市巡游放映包"
GUIDE = """水城绍兴 · 城市三维巡游

一、开始放映
完整解压本目录，保留 dist 文件夹、启动脚本和说明文件的位置。
电脑需有 Node.js 18 或更新版本，以及支持 WebGL 2 的 Edge 或 Chrome。
双击“开始放映.cmd”，保持命令窗口开启，等待出现市域地图。
若系统没有自动打开浏览器，复制命令窗口内以 http://127.0.0.1 开头的完整地址。
点“全屏开讲”或按空格。浏览器需要这次操作才能开启声音和全屏。
只想用当前窗口时点“窗口播放”。回到命令窗口按 Enter 停止服务。
放映服务使用随机端口，只在本机提供只读文件。无需启动 Vite 或安装 npm 依赖。
请不要直接双击 dist/index.html。移动到另一台电脑时请复制完整 ZIP。

二、演示路线
默认 12 个镜头，约 2 分 29 秒，循环放映。加载和慢帧补偿可能稍微延长总时间。
在待机页打开“先讲城市数据”，即可先播六个城市专题，再进古城，共约 3 分 31 秒。
专题地图上的柱子比较各区县的同项数值，金色代表最高值。柱高不代表建筑高度。
从市域下降到越城，沿鲁迅中路行车，经中兴中路右转并停靠。
步行看鲁迅故里、周家新台门和三味书屋，转场八字桥，再回到全市。
点下方“行车”可以直达驾驶段，点镜头名打开目录或更换两种放映顺序。空格暂停或接续。
顶部可换六种主题。右侧打开数据图层、讲解问答或恢复当前镜头。
点景点、建筑或标记看详情。点右上角“地图”可继续自由漫游或进入校园。
建议启用浏览器硬件加速，只开一个三维页面。没有声音时检查标签页、音量和语音开关。

三、使用边界
当前为 2025 年演示数据，统计值、游客量、开放时间和项目点位以官方发布为准。
问答基于本地关键词，讲解使用本地合成语音。默认巡游不需要联网。
外部全景、资料来源与版权链接需要联网。未内置第三方街景或全景作品。
道路按原有路网拟合，车道及街坊、室内、建筑细节部分为展示性复原。
两景区通过转场衔接。画面不适用于导航、工程测量或 1∶1 精度验收。
放映包保留项目原有校园及其他演示入口，仅供本机演示，请在对外发布前核查数据和资源授权。
业务配置、镜头脚本和本地音频分别在 dist/shaoxing/tour 下的 city.json、
script.json 和 voice 文件夹。修改说明见项目的 docs/shaoxing/EXHIBITION.md。

四、资料与署名
绍兴路网、建筑、水面和用地采用 OpenFreeMap 的 OpenMapTiles 数据。
© OpenStreetMap contributors  https://www.openstreetmap.org/copyright
衍生矢量数据位于 dist/shaoxing，依据 ODbL 1.0 提供。
https://opendatacommons.org/licenses/odbl/1-0/
地形来自 AWS Terrain Tiles，边界参考阿里云 DataV。
景区资料参考绍兴市文旅局、鲁迅纪念馆、绍兴文旅集团和用户提供的地图及全景链接。
场景和校园模型沿用项目资源。详细来源及误差说明见 docs/shaoxing/README.md。
"""


def sha256(path):
    with path.open("rb") as stream:
        digest = hashlib.sha256()
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
        return digest.hexdigest()


def windows_text(path, text):
    path.write_bytes(text.replace("\r\n", "\n").replace("\n", "\r\n").encode("utf-8"))


def check_runtime(runtime):
    """只允许捆绑 Windows 官方签名的 Node.js 可执行文件和同目录的完整许可。"""
    binary = runtime.resolve(strict=True)
    license_path = binary.with_name("LICENSE")
    if os.name != "nt" or binary.name.lower() != "node.exe":
        raise ValueError("--runtime 需要 Windows 版 node.exe")
    if "Copyright Node.js contributors" not in license_path.read_text(encoding="utf-8"):
        raise ValueError("请使用安装目录内附带完整 LICENSE 的 Node.js")
    check = (
        "$sig=Get-AuthenticodeSignature -LiteralPath $env:SHAOXING_RUNTIME; "
        "if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'CN=OpenJS Foundation,'){exit 1}"
    )
    shell = shutil.which("pwsh.exe") or "powershell.exe"
    env = {k: v for k, v in os.environ.items() if k.upper() != "PSMODULEPATH"}
    subprocess.run([shell, "-NoProfile", "-NonInteractive", "-Command", check],
                   check=True, env={**env, "SHAOXING_RUNTIME": str(binary)})
    version = subprocess.check_output([str(binary), "-p", "process.version + ' ' + process.arch"],
                                      text=True).strip()
    if int(version.split(".")[0].lstrip("v")) < 18:
        raise ValueError("需要 Node.js 18 或更新版本")
    print(f"OpenJS Foundation 签名通过。Node.js {version} SHA-256 {sha256(binary)}")
    return binary, license_path, version


def package(build, base, runtime=None):
    build, base = build.resolve(), base.resolve()
    folder, archive = base / TITLE, base / (TITLE + ".zip")
    if folder.exists() or archive.exists():
        raise FileExistsError("目标已存在，请指定新的 --output 目录以保留先前版本")
    if build == folder or build in folder.parents:
        raise ValueError("输出目录必须在构建目录之外")
    for name in ("index.html", "shaoxing/tour/script.json", "shaoxing/tour/city.json",
                 "shaoxing/tour/voice/index.json", "shaoxing/tour/cards/luxun-study.webp"):
        if not (build / name).is_file():
            raise FileNotFoundError(build / name)
    inputs = list(build.rglob("*"))
    if any(p.is_symlink() for p in inputs):
        raise ValueError("构建目录含符号链接，请使用单独的 Vite 构建目录")
    included = check_runtime(runtime) if runtime else None
    folder.mkdir(parents=True)
    shutil.copytree(build, folder / "dist")
    for path in inputs:
        if path.is_file() and sha256(path) != sha256(folder / "dist" / path.relative_to(build)):
            raise OSError(f"复制校验失败 {path}")
    scripts = ROOT / "scripts"
    shutil.copyfile(scripts / "shaoxing-exhibit.mjs", folder / "shaoxing-exhibit.mjs")
    windows_text(folder / "开始放映.cmd", (scripts / "shaoxing-screen.cmd").read_text(encoding="utf-8"))
    guide = GUIDE
    if included:
        binary, license_path, version = included
        (folder / "runtime").mkdir()
        for source in (binary, license_path):
            target = folder / "runtime" / source.name
            shutil.copyfile(source, target)
            if sha256(target) != sha256(source):
                raise OSError(f"运行时校验失败 {source}")
        guide = guide.replace("电脑需有 Node.js 18 或更新版本，以及支持 WebGL 2 的 Edge 或 Chrome。",
                              f"已附带 Windows 版 Node.js {version}，无需安装。请使用支持 WebGL 2 的 Edge 或 Chrome。")
        guide += f"内置 Node.js {version} 的版权与第三方许可见 runtime/{license_path.name}。\n"
    windows_text(folder / "放映说明.txt", guide)
    paths = {p.relative_to(base).as_posix(): p for p in sorted(folder.rglob("*")) if p.is_file()}
    with ZipFile(archive, "x", compression=ZIP_DEFLATED, compresslevel=6) as output:
        for name, path in paths.items():
            output.write(path, name)
    with ZipFile(archive) as output:
        if output.testzip() is not None or sorted(output.namelist()) != sorted(paths):
            raise OSError("ZIP 目录或 CRC 校验失败")
        for name, path in paths.items():
            if hashlib.sha256(output.read(name)).hexdigest() != sha256(path):
                raise OSError(f"ZIP 文件内容不一致 {name}")
    print(f"原始构建与复制内容一致。ZIP 目录、CRC 与 {len(paths)} 个文件的 SHA-256 校验通过。")
    print(archive, archive.stat().st_size, "bytes")
    print("SHA-256", sha256(archive))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", type=Path, default=OUTPUT / "projection-build")
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--runtime", type=Path, help="可选，捆绑带有效数字签名和 LICENSE 的 node.exe")
    options = parser.parse_args()
    package(options.build, options.output, options.runtime)
