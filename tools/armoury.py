"""Run after npm run build. Requires Python Playwright and its browser binaries."""
import json
import os
import subprocess
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "/Queen-Victoria-RTS/"
KEY = "victoria.campaign.v1"


class Build(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT / "dist", **kwargs)

    def do_GET(self):
        if not self.path.startswith(BASE):
            self.send_error(404)
            return
        self.path = "/" + self.path[len(BASE):]
        super().do_GET()

    def log_message(self, *args):
        pass


def sample(page, phase):
    result = page.evaluate("""async () => {
      const start = performance.now(), intervals = [];
      let t = start;
      while (t - start < 4000) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        intervals.push(now - t);
        t = now;
      }
      intervals.sort((a,b) => a-b);
      return {fps: intervals.length*1000/(t-start),
              p95Ms: intervals[Math.floor(intervals.length*.95)],
              jsHeap: performance.memory?.usedJSHeapSize};
    }""")
    print(phase, result, flush=True)


def verify(browser, engine, url, fixture):
    page = browser.new_page(viewport={"width": 915, "height": 412},
                            has_touch=True, is_mobile=engine != "firefox")
    page.set_default_timeout(60000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append(r.url) if r.status >= 400 and
            urlsplit(r.url).path.startswith(BASE) else None)
    page.add_init_script(f"""if (!sessionStorage.seeded) {{
      sessionStorage.seeded = "yes";
      localStorage.setItem("{KEY}.previous", {json.dumps(fixture)});
      localStorage.setItem("{KEY}", "{{");
    }}""")

    def tap(label):
        page.get_by_role("button", name=label).first.tap()

    def dialog():
        return page.locator("dialog[open]").last.inner_text()

    page.goto(url)
    page.locator("#campaign").tap()
    assert "previous checkpoint" in dialog()
    tap("Resume campaign")
    page.get_by_role("button", name="Orders and settings").first.wait_for()
    print(engine, browser.version, page.evaluate("""() => {
      const resources = performance.getEntriesByType('resource');
      return {readyMs:performance.now(), requests:resources.length,
              bytes:resources.reduce((n,r)=>n+r.encodedBodySize,0)};
    }"""), flush=True)
    page.wait_for_timeout(1200)
    sample(page, "idle")
    # Short landscape puts order choices over the power icons. A tap must
    # reach the dialog only, even with Phaser listening on window.
    page.set_viewport_size({"width": 568, "height": 320})
    page.wait_for_timeout(500)
    for action in ("Orders and settings", "Oswin Pike", "Attack pawn",
                   "Orders and settings", "Commit round"):
        tap(action)
        if action == "Attack pawn":
            assert page.locator("dialog[open]").count() == 0, "Touch leaked through orders"
    sample(page, "combat")
    page.set_viewport_size({"width": 740, "height": 360})
    page.wait_for_function(f'JSON.parse(localStorage.getItem("{KEY}")).world.turn.round === 2')
    page.reload()
    page.locator("#campaign").tap()
    tap("Resume campaign")
    tap("Orders and settings")
    assert "Round 2" in dialog()
    tap("Campaign saves")
    tap("Previous checkpoint")
    assert "Round 1" in dialog()
    with page.expect_navigation():
        tap("Restore previous")
    assert page.evaluate(f'JSON.parse(localStorage.getItem("{KEY}")).world.turn.round') == 1
    assert not errors, errors
    print(engine, "recovery, combat, resize, reload and rollback passed", flush=True)


if __name__ == "__main__":
    fixture = subprocess.check_output(
        ["node", "node_modules/vite-node/vite-node.mjs", "tools/armoury-fixture.ts"],
        cwd=ROOT, text=True).strip()
    json.loads(fixture)
    with ThreadingHTTPServer(("127.0.0.1", 0), Build) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        for name in sys.argv[1:] or ["chromium", "firefox", "webkit"]:
            options = {}
            if name == "chromium" and os.getenv("CHROMIUM_BIN"):
                options["executable_path"] = os.environ["CHROMIUM_BIN"]
            if name == "chromium" and os.getenv("CANVAS_ONLY"):
                options["args"] = ["--disable-gpu", "--disable-webgl"]
            with getattr(pw, name).launch(**options) as instance:
                verify(instance, name, f"http://127.0.0.1:{server.server_port}{BASE}", fixture)
        server.shutdown()
