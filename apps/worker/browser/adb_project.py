"""Read public ADB project pages in an invisible Chromium session.

The CMS and IATI readers remain plain HTTP. This helper is used only when an
ADB project is absent from IATI or its file cannot be read, and, with
`--cms-clearance`, when Imperva answers a CMS request with its JavaScript check:
then it passes that check once and hands back only Imperva's cookies. stdout is
JSONL; browser diagnostics stay on stderr so the worker can validate every result.
"""

import asyncio
import json
import os
import re
import signal
import subprocess
import sys
import time
from contextlib import redirect_stdout
from pathlib import Path

import nodriver
from nodriver.core.config import find_chrome_executable


PROJECT_ID = re.compile(r"^[0-9]{5}-[0-9]{3}$")
MAX_PROJECTS = 20
MAX_HTML_BYTES = 1_000_000
PAGE_TIMEOUT_SECONDS = 45
RESULT_PREFIX = "PINTELL_ADB_PAGE:"
VERSION = re.compile(r"\d+\.\d+\.\d+\.\d+")

# `--cms-clearance`: pass Imperva's check on the CMS (selfservice.adb.org) once.
CMS_HOME = "https://selfservice.adb.org/OA_HTML/OA.jsp?OAFunc=XXCRS_CSRN_HOME_PAGE"
CMS_READY = "atResults:mstProject:"  # a CSRN row link: the listing rendered
IMPERVA_MARK = "_Incapsula_Resource"
IMPERVA_COOKIE = re.compile(r"^(visid_incap_|incap_ses_|nlbi_|reese84$)")
CLEARANCE_PREFIX = "PINTELL_ADB_CLEARANCE:"


def emit(project_id: str, *, html: str | None = None, error: str | None = None) -> None:
    print(RESULT_PREFIX + json.dumps({"id": project_id, "html": html, "error": error}), flush=True)


def browser_user_agent(executable: str) -> str:
    if sys.platform.startswith("win"):
        versions = [
            name.name for name in Path(executable).parent.iterdir()
            if name.is_dir() and VERSION.fullmatch(name.name)
        ]
        if not versions:
            raise RuntimeError("Chrome version directory was not found")
        version = max(versions, key=lambda value: tuple(map(int, value.split("."))))
        platform = "Windows NT 10.0; Win64; x64"
    else:
        output = subprocess.run(
            [executable, "--version"], capture_output=True, text=True, timeout=5, check=True
        ).stdout
        found = VERSION.search(output)
        if found is None:
            raise RuntimeError("Chromium version was not found")
        version = found.group()
        platform = "X11; Linux x86_64"
    major = version.split(".", 1)[0]
    return (
        f"Mozilla/5.0 ({platform}) AppleWebKit/537.36 (KHTML, like Gecko) "
        f"Chrome/{major}.0.0.0 Safari/537.36"
    )


async def read_page(page: nodriver.Tab, project_id: str) -> nodriver.Tab:
    url = f"https://www.adb.org/projects/{project_id}/main"
    try:
        page = await asyncio.wait_for(page.get(url), timeout=PAGE_TIMEOUT_SECONDS)
        deadline = time.monotonic() + PAGE_TIMEOUT_SECONDS
        while time.monotonic() < deadline:
            title = str(await page.evaluate("document.title") or "")
            if project_id in title and "Cloudflare" not in title:
                html = await page.get_content()
                if len(html.encode("utf-8")) > MAX_HTML_BYTES:
                    emit(project_id, error="ADB project page exceeds the size limit")
                elif "Project Number" not in html or project_id not in html:
                    emit(project_id, error="ADB project page has no project details")
                else:
                    emit(project_id, html=html)
                return page
            if "Attention Required" in title and "Cloudflare" in title:
                emit(project_id, error="Cloudflare blocked the browser session")
                return page
            if "Page not Found" in title:
                emit(project_id, error="ADB project page does not exist")
                return page
            await asyncio.sleep(1)
        emit(project_id, error="Timed out waiting for the ADB project page")
    except Exception as error:
        emit(project_id, error=f"Browser read failed: {type(error).__name__}")
    return page


async def cms_clearance(browser: nodriver.Browser, agent: str) -> int:
    """Open the CMS until its listing renders, then print only Imperva's cookies.

    The worker keeps its own OA Framework session: a browser's JSESSIONID and
    form state are not valid for it, so they are never handed back.
    """
    page = await asyncio.wait_for(browser.get(CMS_HOME), timeout=PAGE_TIMEOUT_SECONDS)
    deadline = time.monotonic() + 2 * PAGE_TIMEOUT_SECONDS
    stalled = reloads = 0
    while time.monotonic() < deadline:
        html = await page.get_content()
        if CMS_READY in html:
            cookies = [
                {"name": c.name, "value": c.value, "domain": c.domain, "path": c.path or "/"}
                for c in await browser.cookies.get_all()
                if IMPERVA_COOKIE.match(c.name) and c.domain.endswith("adb.org")
            ]
            if not cookies:
                print("The CMS rendered without Imperva cookies", file=sys.stderr)
                return 1
            print(CLEARANCE_PREFIX + json.dumps({"userAgent": agent, "cookies": cookies}), flush=True)
            return 0
        stalled += 1
        # A check that has not cleared after 8 s is reloaded, at most three times.
        if IMPERVA_MARK in html and stalled >= 8 and reloads < 3:
            reloads += 1
            stalled = 0
            try:
                await asyncio.wait_for(page.reload(ignore_cache=True), timeout=20)
            except Exception:
                pass
        await asyncio.sleep(1)
    print(f"Imperva's check did not clear (reloads: {reloads})", file=sys.stderr)
    return 1


async def main(project_ids: list[str]) -> int:
    clearance = project_ids == ["--cms-clearance"]
    if not clearance and (
        not project_ids
        or len(project_ids) > MAX_PROJECTS
        or any(PROJECT_ID.fullmatch(project_id) is None for project_id in project_ids)
    ):
        print("Expected 1–20 ADB project numbers, or --cms-clearance", file=sys.stderr)
        return 2

    executable = os.getenv("ADB_CHROME_PATH") or str(find_chrome_executable())
    agent = browser_user_agent(executable)
    if sys.platform.startswith("linux"):
        # The production container has a read-only root and writable /tmp.
        os.environ["HOME"] = "/tmp"
        os.environ.setdefault("XDG_CACHE_HOME", "/tmp/adb-chrome-cache")
        os.environ.setdefault("XDG_CONFIG_HOME", "/tmp/adb-chrome-config")
    stop_on_sigterm()
    browser = None
    try:
        with redirect_stdout(sys.stderr):
            browser = await nodriver.start(
                headless=True,
                # Docker runs as an unprivileged user with all capabilities dropped;
                # Chromium cannot create its own user namespace there.
                sandbox=False,
                browser_executable_path=executable,
                browser_args=[
                    "--window-size=1280,900",
                    f"--user-agent={agent}",
                    "--disable-blink-features=AutomationControlled",
                    "--no-first-run",
                    "--disable-dev-shm-usage",
                    "--disk-cache-size=16777216",
                ],
            )
        if clearance:
            return await cms_clearance(browser, agent)
        page = await browser.get("about:blank")
        for project_id in project_ids:
            page = await read_page(page, project_id)
    finally:
        if browser is not None:
            with redirect_stdout(sys.stderr):
                browser.stop()
    return 0


def stop_on_sigterm() -> None:
    """Turn the worker's SIGTERM into a cancellation of this run.

    The worker sends SIGTERM on a timeout, an output cap or a cancelled job.
    Python's default handling exits on the spot and skips every `finally`, so
    `browser.stop()` never ran and Chromium outlived the helper. Cancelling the
    task instead unwinds it through `finally`. Windows' event loop has no
    signal handlers; there the worker ends the whole process tree itself.
    """
    task = asyncio.current_task()
    if task is None:
        return
    try:
        asyncio.get_running_loop().add_signal_handler(signal.SIGTERM, task.cancel)
    except (NotImplementedError, AttributeError):
        pass


if __name__ == "__main__":
    try:
        raise SystemExit(asyncio.run(main(sys.argv[1:])))
    except asyncio.CancelledError:
        # Stopped by the worker's SIGTERM, after the browser was closed.
        raise SystemExit(128 + signal.SIGTERM) from None
    except (OSError, RuntimeError) as error:
        print(f"ADB browser could not start: {type(error).__name__}", file=sys.stderr)
        raise SystemExit(1) from error
