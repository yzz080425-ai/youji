"""后台启动器：用 pythonw 跑，没有黑窗，输出写到 data/server.log。

- 已经在监听端口就不重复启动（避免端口冲突刷日志）
- 端口优先读 config.json 的 port，其次是环境变量 PORT，默认 8787
- stdout/stderr 全部落到日志，出问题能回头看
"""

import datetime
import io
import json
import os
import socket
import sys

PORT = 8787
BASE = os.path.dirname(os.path.abspath(__file__))
os.chdir(BASE)

# 端口：环境变量 > config.json > 默认 8787
try:
    if os.environ.get("PORT"):
        PORT = int(os.environ["PORT"])
    else:
        with open(os.path.join(BASE, "config.json"), encoding="utf-8-sig") as _f:
            PORT = int(json.load(_f).get("port") or PORT)
except Exception:
    pass

log_dir = os.path.join(BASE, "data")
os.makedirs(log_dir, exist_ok=True)
log_path = os.path.join(log_dir, "server.log")


def already_running() -> bool:
    probe = socket.socket()
    probe.settimeout(1)
    try:
        probe.connect(("127.0.0.1", PORT))
        return True
    except OSError:
        return False
    finally:
        probe.close()


class Tee(io.TextIOBase):
    def __init__(self, path: str) -> None:
        self.f = open(path, "a", encoding="utf-8", buffering=1)
        stamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        self.f.write("\n===== start %s =====\n" % stamp)

    def write(self, s: str) -> int:
        try:
            self.f.write(s)
        except Exception:
            pass
        return len(s)

    def flush(self) -> None:
        try:
            self.f.flush()
        except Exception:
            pass


if already_running():
    sys.exit(0)

sys.stdout = sys.stderr = Tee(log_path)

target = os.path.join(BASE, "server.py")
sys.argv = [target, str(PORT), "0.0.0.0"]
with open(target, encoding="utf-8") as fh:
    code = compile(fh.read(), target, "exec")
exec(code, {"__name__": "__main__", "__file__": target})
