"""Browser-Use sidecar (Phase 70) — HTTP-мост gateway → browser automation.

Endpoints:
    GET  /health   — liveness для gateway testEnvironment.
    POST /execute  — { task, ticketId?, maxSteps?, allowedDomains? }
                     → { screenshot?, actions, finalState }.
    POST /act      — Phase 71: single computer-use action (Anthropic
                     computer_20250124 semantics) → { screenshot, output?, error? }.
                     После КАЖДОГО действия возвращается свежий скриншот —
                     это фидбэк для CUA-loop (модель видит результат хода).

Два режима:
    1. full-agent — если установлен пакет `browser_use` И задан LLM-ключ
       (env BROWSER_USE_LLM_API_KEY, провайдер через BROWSER_USE_LLM_PROVIDER).
       Единственная точка зависимости от внешнего API: `from browser_use
       import Agent` + `await Agent(task=..., llm=...).run()`.
    2. fallback (Playwright) — без ключа: извлекает первый http(s) URL из
       task, открывает его, возвращает screenshot (base64 PNG) + finalState.
       Этого достаточно для задач "открой X и покажи скриншот".

Безопасность (enforced здесь, не только на gateway):
    - allowed_domains: любой http(s) URL из task / редирект обязан совпадать
      с allowlist (если задана). Без allowlist — любой публичный http(s),
      но file://, ftp://, data:, javascript: запрещены всегда.
    - Приватные/loopback/metadata хосты запрещены (SSRF) по умолчанию.
      Loopback разрешается только при явном BROWSER_USE_ALLOW_LOCALHOST=1.
      Метадата 169.254.169.254 запрещён всегда.
    - maxSteps ограничен 50; task — 8000 символов.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import secrets
import os
import re
import urllib.parse
import uuid
import time
from typing import Any, Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

app = FastAPI(title="browser-use-sidecar", version="0.1.0")

def _valid_bearer_token(authorization: Optional[str], expected_token: str) -> bool:
    """Optional constant-time shared-token check; an unset token preserves loopback-only dev mode."""
    if not expected_token:
        return True
    return hmac.compare_digest((authorization or "").encode("utf-8"), f"Bearer {expected_token}".encode("utf-8"))


@app.middleware("http")
async def require_browser_sidecar_token(request: Request, call_next):
    # Keep liveness probes unauthenticated; every browser/control endpoint is gated
    # whenever BROWSER_USE_TOKEN is configured.
    if request.method == "GET" and request.url.path == "/health":
        return await call_next(request)
    expected_token = os.environ.get("BROWSER_USE_TOKEN", "").strip()
    if not _valid_bearer_token(request.headers.get("authorization"), expected_token):
        return JSONResponse(status_code=401, content={"detail": "unauthorized"})
    return await call_next(request)


# Браузер (панель Agent Tasks) ходит сюда кросс-доменно
# (5173/5199/... -> 3100): без CORS preflight OPTIONS даёт 405 и fetch
# падает с голым 'Failed to fetch', хотя curl работает. Открываем только
# loopback-источники (sidecar и так слушает 127.0.0.1).
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Browser-Operation-Id"],
    max_age=600,
)

MAX_TASK_CHARS = 8000
MAX_STEPS = 50
NAV_TIMEOUT_MS = 30_000

# Транспорт скриншотов: полный PNG 1280x800 (~50-150 КБ base64) рвёт
# JSON на обрезанных каналах (gateway transcript, клиентские слайсы) —
# в UI падал сырой обрезанный blob вместо картинки (баг из панели).
# Сжимаем до JPEG max-width 768 / q60 (~5-15 КБ): для просмотра и LLM
# vision достаточно, транспорт цел. Без PIL — честный passthrough PNG.
SHOT_MAX_WIDTH = 768
SHOT_JPEG_QUALITY = 60


def _compact_shot(png_bytes: bytes) -> str:
    """PNG bytes -> base64 компактного JPEG (или исходный PNG без PIL)."""
    try:
        import io

        from PIL import Image

        img = Image.open(io.BytesIO(png_bytes)).convert("RGB")
        if img.width > SHOT_MAX_WIDTH:
            img = img.resize((SHOT_MAX_WIDTH, int(img.height * SHOT_MAX_WIDTH / img.width)))
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=SHOT_JPEG_QUALITY)
        return base64.b64encode(buf.getvalue()).decode()
    except Exception:
        return base64.b64encode(png_bytes).decode()


def _launch_kwargs() -> dict[str, Any]:
    """Параметры запуска браузера. Default — bundled chromium
    (`playwright install chromium`, docker-путь). Для нативного запуска
    без скачивания: BROWSER_USE_CHANNEL=msedge|chrome — системный браузер
    (Windows: Edge уже стоит; headless-режим, скриншоты работают)."""
    channel = os.environ.get("BROWSER_USE_CHANNEL", "").strip().lower()
    if channel in ("msedge", "edge"):
        return {"channel": "msedge", "args": ["--no-sandbox"]}
    if channel in ("chrome", "google-chrome"):
        return {"channel": "chrome", "args": ["--no-sandbox"]}
    return {"args": ["--no-sandbox"]}

URL_RE = re.compile(r"https?://[^\s\"'<>]+", re.IGNORECASE)
# Голые домены ("открой google.com", "screenshot example.com/page"):
# без схемы считаем https://. Осторожно: не матчим e-mail (user@host),
# версии (1.2.3 — TLD обязан быть буквенным) и хвосты путей без хоста.
DOMAIN_RE = re.compile(
    r"(?<![\w@.-])((?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})(/[^\s\"'<>]*)?",
    re.IGNORECASE,
)

from ssrf_guard import is_blocked_host as _is_blocked_host


class ExecuteRequest(BaseModel):
    task: str = Field(min_length=1, max_length=MAX_TASK_CHARS)
    ticketId: Optional[str] = Field(default=None, max_length=120)
    maxSteps: Optional[int] = Field(default=15, ge=1, le=MAX_STEPS)
    allowedDomains: Optional[list[str]] = None


def _check_url(url: str, allowed: Optional[list[str]]) -> str:
    """Валидирует URL задачи/редиректа. Возвращает нормализованный URL."""
    try:
        parsed = urllib.parse.urlparse(url)
    except Exception:
        raise HTTPException(status_code=422, detail=f"bad url: {url[:120]}")
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(status_code=422, detail=f"only http(s) urls allowed: {parsed.scheme or '(none)'}")
    if parsed.username or parsed.password:
        raise HTTPException(status_code=422, detail="credentials in url blocked")
    host = (parsed.hostname or "").lower()
    reason = _is_blocked_host(host)
    if reason:
        raise HTTPException(status_code=422, detail=reason)
    if allowed:
        allow = {d.strip().lower().lstrip(".") for d in allowed if d.strip()}
        if not any(host == d or host.endswith("." + d) for d in allow):
            raise HTTPException(status_code=422, detail=f"domain not allowed: {host}")
    return parsed.geturl()


def _extract_urls(task: str) -> list[str]:
    urls = URL_RE.findall(task)
    if urls:
        return urls
    m = DOMAIN_RE.search(task)
    if m:
        return [f"https://{m.group(0)}"]
    return []


def _agent_configured() -> bool:
    return bool(os.environ.get("BROWSER_USE_LLM_API_KEY"))


@app.get("/health")
def health() -> dict[str, Any]:
    return {"ok": True, "agent": _agent_configured(), "maxSteps": MAX_STEPS}


def _legacy_execute_enabled() -> bool:
    """The autonomous legacy endpoint stays off unless an operator opts in explicitly."""
    return os.environ.get("BROWSER_USE_LEGACY_EXECUTE_ENABLED", "").strip().lower() in ("1", "true", "yes")


@app.post("/execute")
async def execute(req: ExecuteRequest) -> dict[str, Any]:
    if not _legacy_execute_enabled():
        raise HTTPException(
            status_code=410,
            detail="legacy autonomous /execute is disabled; use the governed Assistant browser actions",
        )
    allowed = req.allowedDomains or (
        [d.strip() for d in os.environ.get("BROWSER_USE_ALLOWED_DOMAINS", "").split(",") if d.strip()]
        or None
    )
    for url in _extract_urls(req.task):
        _check_url(url, allowed)

    if _agent_configured():
        return await _run_agent(req, allowed)
    return await _run_playwright_fallback(req, allowed)


_agent_browser_proc = None
_agent_browser_lock = asyncio.Lock()

_EDGE_BINARIES = [
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
]


def _find_edge_binary() -> Optional[str]:
    explicit = os.environ.get("BROWSER_USE_EDGE_BINARY", "").strip()
    if explicit and os.path.isfile(explicit):
        return explicit
    for cand in _EDGE_BINARIES:
        if os.path.isfile(cand):
            return cand
    return None


def _cdp_alive(cdp_base: str, timeout: float = 3.0) -> bool:
    import urllib.request

    try:
        with urllib.request.urlopen(f"{cdp_base}/json/version", timeout=timeout) as r:
            return r.status == 200
    except Exception:
        return False


async def _ensure_agent_browser() -> Optional[str]:
    """Локальный браузер с CDP для Agent (native-запуск без скачивания).

    Возвращает cdp base URL или None (тогда Agent сам provision'ит
    браузер — docker-путь без изменений). Процесс Edge держится один на
    всё время жизни sidecar (отдельный temp-профиль, системный профиль
    пользователя НЕ трогаем). Явный BROWSER_USE_CDP_URL — приоритет.
    """
    explicit = os.environ.get("BROWSER_USE_CDP_URL", "").strip().rstrip("/")
    if explicit:
        return explicit
    port = int(os.environ.get("BROWSER_USE_CDP_PORT", "9222") or 9222)
    base = f"http://127.0.0.1:{port}"
    if _cdp_alive(base):
        return base
    binary = _find_edge_binary()
    if not binary:
        return None
    global _agent_browser_proc
    async with _agent_browser_lock:
        if _agent_browser_proc is not None and _agent_browser_proc.poll() is None and _cdp_alive(base):
            return base
        import subprocess
        import tempfile as _tf

        profile = os.path.join(_tf.gettempdir(), "browser-use-sidecar-edge-profile")
        os.makedirs(profile, exist_ok=True)
        try:
            _agent_browser_proc = subprocess.Popen(
                [
                    binary,
                    "--headless=new",
                    f"--remote-debugging-port={port}",
                    "--no-first-run",
                    "--no-default-browser-check",
                    f"--user-data-dir={profile}",
                    "about:blank",
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        except OSError:
            _agent_browser_proc = None
            return None
        for _ in range(90):
            await asyncio.sleep(0.5)
            if _agent_browser_proc.poll() is not None:
                _agent_browser_proc = None
                return None
            if _cdp_alive(base):
                return base
        return None


async def _run_agent(req: ExecuteRequest, allowed: Optional[list[str]]) -> dict[str, Any]:
    """Full-agent режим через библиотеку browser-use."""
    try:
        from browser_use import Agent  # единственная точка зависимости от browser-use API
    except ImportError:
        raise HTTPException(
            status_code=501,
            detail="browser_use package not installed but BROWSER_USE_LLM_API_KEY is set",
        )
    # The SuperAgents OS browser sidecar is Gemini-only: never silently route
    # browser work through a paid OpenAI/Anthropic provider.
    provider = os.environ.get("BROWSER_USE_LLM_PROVIDER", "google").lower()
    if provider not in ("google", "gemini"):
        raise HTTPException(
            status_code=403,
            detail="browser-use sidecar is configured for Gemini only; paid provider fallback is disabled",
        )
    model = os.environ.get("BROWSER_USE_LLM_MODEL", "gemini-3.8-flash")
    llm = _make_llm(provider, model)
    steps = req.maxSteps or 15
    task = req.task
    if allowed:
        task = (
            f"{task}\n\nOnly visit these domains: {', '.join(allowed)}. "
            "Never navigate to internal, loopback or metadata addresses."
        )
    try:
        # Локальный браузер по CDP (native Windows: системный Edge, иначе
        # Agent 30с ждёт свой и падает BrowserStartEvent timeout). В docker
        # бинарника нет → None → старое поведение (Agent provision'ит сам).
        cdp = await _ensure_agent_browser()
        if cdp:
            from browser_use.browser.session import BrowserSession

            session = BrowserSession(cdp_url=cdp, is_local=cdp.startswith("http://127.0.0.1"))
            agent = Agent(task=task, llm=llm, max_actions_per_step=5, browser_session=session)
        else:
            agent = Agent(task=task, llm=llm, max_actions_per_step=5)
        history = await agent.run(max_steps=steps)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"browser-use agent failed: {str(e)[:500]}")
    screenshot = _history_screenshot(history)
    return {
        "screenshot": screenshot,
        "actions": _history_actions(history),
        "finalState": _history_final(history),
        "ticketId": req.ticketId,
    }


def _make_llm(provider: str, model: str) -> Any:
    """Нативные LLM-классы browser-use (НЕ langchain: Agent требует
    browser_use.llm.base.BaseChatModel — langchain-объекты несовместимы,
    проверено сигнатурой Agent.__init__).
    - gemini/google → browser_use.llm.google.ChatGoogle (тот же AI Studio key);
    - openai/anthropic → browser_use.llm.litellm.ChatLiteLLM (имена моделей
      вида gpt-.../claude-... резолвятся самим litellm; base_url — для
      совместимых прокси).
    """
    key = os.environ["BROWSER_USE_LLM_API_KEY"]
    base = os.environ.get("BROWSER_USE_LLM_BASE_URL")
    if provider in ("gemini", "google"):
        from browser_use.llm.google import ChatGoogle

        return ChatGoogle(model=model, api_key=key)
    if provider in ("openai", "anthropic"):
        from browser_use.llm.litellm import ChatLiteLLM

        kwargs: dict[str, Any] = {"model": model, "api_key": key}
        if base:
            kwargs["api_base"] = base
        return ChatLiteLLM(**kwargs)
    raise HTTPException(status_code=500, detail=f"unsupported BROWSER_USE_LLM_PROVIDER: {provider}")


def _history_screenshot(history: Any) -> Optional[str]:
    # AgentHistoryList.screenshots() — МЕТОД (n_last, ...), не поле:
    # брать без вызова = вечно None (проверено инспекцией пакета).
    try:
        shots_fn = getattr(history, "screenshots", None)
        shots = shots_fn() if callable(shots_fn) else (shots_fn or [])
        valid = [s for s in shots if isinstance(s, str) and s]
        if valid:
            s = valid[-1]
            return s if len(s) < 200_000 else s[:200_000]
    except Exception:
        pass
    return None


def _history_actions(history: Any) -> Any:
    # Аналогично: urls() — метод.
    try:
        urls_fn = getattr(history, "urls", None)
        urls = urls_fn() if callable(urls_fn) else urls_fn
        if urls:
            return [{"url": u} for u in list(urls)[-50:] if isinstance(u, str)]
        actions_fn = getattr(history, "action_names", None)
        actions = actions_fn() if callable(actions_fn) else actions_fn
        if actions:
            return list(actions)[-50:]
        return str(history)[-2000:]
    except Exception:
        return []


def _history_final(history: Any) -> Any:
    try:
        result = getattr(history, "final_result", None)
        if callable(result):
            result = result()
        if result is not None:
            return str(result)[:4000]
        return str(history)[-4000:]
    except Exception:
        return None


async def _run_playwright_fallback(req: ExecuteRequest, allowed: Optional[list[str]]) -> dict[str, Any]:
    """Без LLM-ключа: открыть первый URL из task, вернуть скриншот."""
    from playwright.async_api import async_playwright

    urls = _extract_urls(req.task)
    if not urls:
        raise HTTPException(status_code=422, detail="fallback mode needs an http(s) URL in task (no LLM key set)")
    target = _check_url(urls[0], allowed)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(**_launch_kwargs())
        try:
            page = await browser.new_page(viewport={"width": 1280, "height": 800})

            async def _guard_request(route):
                try:
                    _check_url(route.request.url, allowed)
                    await route.continue_()
                except HTTPException:
                    await route.abort()

            await page.route("**/*", _guard_request)
            try:
                resp = await page.goto(target, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
                _check_url(page.url, allowed)
                status = resp.status if resp else None
            except Exception as e:
                raise HTTPException(status_code=502, detail=f"navigation failed: {str(e)[:300]}")
            shot = _compact_shot(await page.screenshot(full_page=False))
            title = await page.title()
            return {
                "screenshot": shot,
                "actions": [{"goto": target, "httpStatus": status}],
                "finalState": {"url": page.url, "title": title[:300], "mode": "playwright-fallback"},
                "ticketId": req.ticketId,
            }
        finally:
            await browser.close()


# ─── Phase 71: action-level actuator (/act) ──────────────────────────
# Маппинг действий Anthropic computer_20250124 на Playwright.
# Координаты — абсолютные пиксели (как у Anthropic); страница держится
# персистентной (один browser на процесс), viewport подгоняется под
# displayWidthPx/displayHeightPx из запроса (default 1280x800 — совпадает
# с дефолтом ComputerUseLoopService).

ACT_VIEWPORT_W = 1280
ACT_VIEWPORT_H = 800
ACT_TEXT_LIMIT = 2000
ACT_WAIT_MAX_MS = 10_000

# Подмножество Anthropic + прагматичное расширение goto (навигация нужна
# loop для старта; enforced тем же domain-allowlist что /execute).
ACT_ACTIONS = frozenset({
    "screenshot", "mouse_move",
    "left_click", "right_click", "middle_click",
    "double_click", "triple_click",
    "left_click_drag", "left_mouse_down", "left_mouse_up",
    "scroll", "type", "key", "hold_key", "wait", "goto",
    # Gemini Computer Use (история браузера вместо новых вкладок).
    "go_forward", "go_back",
})

# Anthropic key-имена → Playwright keyboard.press.
ACT_KEY_ALIASES = {
    "return": "Enter", "enter": "Enter", "tab": "Tab", "space": " ",
    "escape": "Escape", "esc": "Escape", "backspace": "Backspace",
    "delete": "Delete", "up": "ArrowUp", "down": "ArrowDown",
    "left": "ArrowLeft", "right": "ArrowRight",
    "home": "Home", "end": "End", "pageup": "PageUp", "pagedown": "PageDown",
}


class ActRequest(BaseModel):
    action: str = Field(min_length=1, max_length=64)
    coordinate: Optional[list[float]] = None
    start_coordinate: Optional[list[float]] = None
    text: Optional[str] = Field(default=None, max_length=ACT_TEXT_LIMIT)
    # Gemini type_text_at: фокус по координате + флаги (см. docs computer-use).
    press_enter: Optional[bool] = None
    clear_before_typing: Optional[bool] = None
    scroll_direction: Optional[str] = None
    scroll_amount: Optional[int] = Field(default=None, ge=1, le=50)
    duration_ms: Optional[int] = Field(default=None, ge=0, le=ACT_WAIT_MAX_MS)
    url: Optional[str] = None
    displayWidthPx: Optional[int] = Field(default=None, ge=1, le=7680)
    displayHeightPx: Optional[int] = Field(default=None, ge=1, le=4320)
    ticketId: Optional[str] = Field(default=None, max_length=120)
    allowedDomains: Optional[list[str]] = None


def _act_coord(value: Any, width: int, height: int, name: str) -> tuple[float, float]:
    if not isinstance(value, (list, tuple)) or len(value) != 2:
        raise HTTPException(status_code=422, detail=f"{name} must be [x, y]")
    try:
        x, y = float(value[0]), float(value[1])
    except (TypeError, ValueError):
        raise HTTPException(status_code=422, detail=f"{name} must be [x, y] numbers")
    if not (0 <= x < width and 0 <= y < height):
        raise HTTPException(status_code=422, detail=f"{name} [{x}, {y}] outside {width}x{height}")
    return x, y


def _act_key_name(text: str) -> str:
    t = (text or "").strip()
    if not t:
        raise HTTPException(status_code=422, detail="key: text is required")
    if "+" in t or len(t) > 1:
        # Комбо вида ctrl+c / один именованный ключ.
        parts = [ACT_KEY_ALIASES.get(p.strip().lower(), p.strip()) for p in t.split("+")]
        if len(parts) == 1:
            return parts[0]
        mods = {"ctrl": "Control", "control": "Control", "alt": "Alt", "shift": "Shift", "meta": "Meta", "cmd": "Meta"}
        return "+".join(mods.get(p.lower(), p) if i < len(parts) - 1 else parts[i] for i, p in enumerate(parts))
    return t


_act_lock = asyncio.Lock()
# Serializes all operations against the persistent /act page, including semantic refs.
_act_session_lock = asyncio.Lock()
_act_pw = None
_act_browser = None
_act_page = None
_act_viewport: tuple[int, int] | None = None
_semantic_snapshots: dict[str, dict[str, Any]] = {}
_SEMANTIC_SNAPSHOT_TTL_SECONDS = 90
_SEMANTIC_SNAPSHOT_LIMIT = 10
_SEMANTIC_DIGEST_KEY = secrets.token_bytes(32)


async def _dispose_semantic_snapshot(snapshot_id: str) -> None:
    snapshot = _semantic_snapshots.pop(snapshot_id, None)
    if not snapshot:
        return
    for item in snapshot.get('refs', {}).values():
        handle = item.get('handle')
        if handle is not None:
            try:
                await handle.dispose()
            except Exception:
                pass


_SEMANTIC_ELEMENT_SELECTOR = ','.join([
    'a[href]', 'button', 'input:not([type="hidden"])', 'textarea',
    'select', '[role="button"]', '[role="link"]', '[role="checkbox"]',
    '[role="radio"]', '[role="tab"]', '[role="menuitem"]',
    '[role="switch"]', '[role="option"]', '[role="combobox"]',
    '[tabindex]:not([tabindex="-1"])',
])


def _semantic_value_digest(value: str) -> str:
    """Process-keyed digest; field contents are never retained in the snapshot registry."""
    return hmac.new(_SEMANTIC_DIGEST_KEY, value.encode('utf-8'), hashlib.sha256).hexdigest()


def _is_fillable_semantic_identity(identity: dict[str, Any]) -> bool:
    """Allow only visible, enabled, non-sensitive native text controls."""
    return (
        identity.get('inputKind') in ('text', 'search', 'email', 'url', 'tel', 'textarea') and
        not identity.get('readOnly') and
        not identity.get('disabled') and
        not identity.get('password') and
        not identity.get('sensitive')
    )


async def _semantic_handle_state(handle: Any) -> dict[str, Any]:
    """Read identity and interactability from the exact DOM node held by Playwright."""
    return await handle.evaluate("""(el) => {
        const inferRole = (node) => {
            const explicit = node.getAttribute('role');
            if (explicit) return explicit.slice(0, 32);
            const tag = node.tagName.toLowerCase();
            if (tag === 'a') return 'link';
            if (tag === 'button') return 'button';
            if (tag === 'textarea') return 'textbox';
            if (tag === 'select') return node.multiple ? 'listbox' : 'combobox';
            if (tag === 'input') {
                const type = (node.getAttribute('type') || 'text').toLowerCase();
                if (['button','submit','reset','image'].includes(type)) return 'button';
                if (type === 'checkbox') return 'checkbox';
                if (type === 'radio') return 'radio';
                if (type === 'search') return 'searchbox';
                return 'textbox';
            }
            return 'generic';
        };
        const nameOf = (node) => {
            const aria = node.getAttribute('aria-label');
            if (aria) return aria;
            const labelled = node.getAttribute('aria-labelledby');
            if (labelled) {
                const text = labelled.split(/\\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ');
                if (text.trim()) return text;
            }
            if (node.labels?.length) {
                const text = Array.from(node.labels).map(label => label.textContent || '').join(' ');
                if (text.trim()) return text;
            }
            return node.innerText || node.textContent || node.getAttribute('alt') ||
                node.getAttribute('title') || node.getAttribute('placeholder') || '';
        };
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        const visible = el.isConnected && style.display !== 'none' &&
            style.visibility !== 'hidden' && Number(style.opacity) !== 0 &&
            rect.width > 0 && rect.height > 0 && rect.bottom >= 0 &&
            rect.right >= 0 && rect.top <= innerHeight && rect.left <= innerWidth;
        return {
            connected: el.isConnected,
            role: inferRole(el),
            name: String(nameOf(el) || '').replace(/\\s+/g, ' ').trim().slice(0, 120),
            visible,
            disabled: Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true'),
            password: el instanceof HTMLInputElement && el.type.toLowerCase() === 'password',
            readOnly: Boolean(el.readOnly),
            inputKind: (() => {
                if (el instanceof HTMLTextAreaElement) return 'textarea';
                if (!(el instanceof HTMLInputElement)) return null;
                const type = (el.getAttribute('type') || 'text').toLowerCase();
                return ['text', 'search', 'email', 'url', 'tel'].includes(type) ? type : null;
            })(),
            sensitive: (() => {
                const type = el instanceof HTMLInputElement ? el.type.toLowerCase() : '';
                const metadata = [
                    el.getAttribute('name') || '',
                    el.getAttribute('autocomplete') || '',
                    el.getAttribute('id') || '',
                    el.getAttribute('placeholder') || '',
                    el.getAttribute('aria-label') || ''
                ].join(' ').toLowerCase();
                return type === 'password' ||
                    /(?:pass(?:word|wd)?|otp|one.?time|verification|auth.?code|token|secret|credit.?card|card.?number|card.?exp|cc-(?:number|name|exp|type|csc)|cvv|cvc|iban|routing|bank.?account|account.?number|payment|billing|security.?code|\bpin\b|парол|код.?подтверж|секрет|карт[аы]|срок.?действия.?карт|cvv)/i.test(metadata) ||
                    /^(?:cc-|current-password|new-password|one-time-code)/i.test(el.getAttribute('autocomplete') || '');
            })()
        };
    }""")


_RESTRICTED_BROWSER_TARGET_RE = re.compile(
    r"(?:delete|remove|destroy|logout|sign.?out|unsubscribe|cancel|payment|checkout|purchase|transfer|withdraw|deposit|оплат|удал|выход|отмен|перевод|плат[её]ж)",
    re.IGNORECASE,
)


def _is_restricted_browser_target(value: str) -> bool:
    return bool(_RESTRICTED_BROWSER_TARGET_RE.search(value or ""))


def _semantic_link_preview(base_url: str, href: Optional[str], allowed: Optional[list[str]]) -> Optional[str]:
    """Return a safe origin+path preview; never expose query strings or fragments."""
    if not href:
        return None
    try:
        target = _check_url(urllib.parse.urljoin(base_url, href), allowed)
        parsed = urllib.parse.urlparse(target)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return None
        return f"{parsed.scheme}://{parsed.netloc}{parsed.path[:160]}"
    except HTTPException:
        return None


async def _guard_browser_request(route, allowed: Optional[list[str]]) -> None:
    """Block private/invalid destinations for every browser request, not only top-level navigation."""
    try:
        _check_url(route.request.url, allowed)
    except HTTPException:
        await route.abort()
        return
    await route.continue_()


async def _ensure_act_page(width: int, height: int):
    """Персистентная страница; пересоздаётся при смене viewport."""
    global _act_pw, _act_browser, _act_page, _act_viewport
    async with _act_lock:
        if _act_page is not None and _act_viewport == (width, height):
            return _act_page
        from playwright.async_api import async_playwright

        if _act_browser is not None:
            try:
                await _act_browser.close()
            except Exception:
                pass
            _act_browser, _act_page = None, None
        if _act_pw is None:
            _act_pw = await async_playwright().start()
        _act_browser = await _act_pw.chromium.launch(**_launch_kwargs())
        _act_page = await _act_browser.new_page(viewport={"width": width, "height": height})
        default_allowed = [
            d.strip() for d in os.environ.get("BROWSER_USE_ALLOWED_DOMAINS", "").split(",") if d.strip()
        ] or None

        async def _persistent_request_guard(route):
            await _guard_browser_request(route, default_allowed)

        # Keep SSRF protection active for the lifetime of the persistent page,
        # including delayed fetch/XHR, frames, and subresources after navigation.
        await _act_page.route("**/*", _persistent_request_guard)
        _act_viewport = (width, height)
        return _act_page


class SnapshotRequest(BaseModel):
    ticketId: Optional[str] = Field(default=None, max_length=120)
    displayWidthPx: Optional[int] = Field(default=None, ge=1, le=7680)
    displayHeightPx: Optional[int] = Field(default=None, ge=1, le=4320)
    allowedDomains: Optional[list[str]] = None


async def _snapshot_locked(req: SnapshotRequest) -> dict[str, Any]:
    """Read-only semantic snapshot of the current persistent Playwright page.

    Element names are untrusted page content. Never include input values,
    raw HTML, attributes, cookies, URL paths, query strings, or fragments.
    References are scoped to this response and are not actionable yet.
    """
    width = req.displayWidthPx or ACT_VIEWPORT_W
    height = req.displayHeightPx or ACT_VIEWPORT_H
    page = await _ensure_act_page(width, height)
    if not page.url or page.url == "about:blank":
        raise HTTPException(status_code=409, detail="no active page; navigate before requesting a snapshot")
    allowed = req.allowedDomains or (
        [d.strip() for d in os.environ.get("BROWSER_USE_ALLOWED_DOMAINS", "").split(",") if d.strip()]
        or None
    )
    validated_url = _check_url(page.url, allowed)

    ref_handles: dict[str, dict[str, Any]] = {}
    properties: dict[str, Any] = {}
    processed_property_keys: set[str] = set()
    node_array_handle = None
    try:
        node_array_handle = await page.evaluate_handle("""(selector) => {
            const inferRole = (el) => {
                const explicit = el.getAttribute('role');
                if (explicit) return explicit.slice(0, 32);
                const tag = el.tagName.toLowerCase();
                if (tag === 'a') return 'link';
                if (tag === 'button') return 'button';
                if (tag === 'textarea') return 'textbox';
                if (tag === 'select') return el.multiple ? 'listbox' : 'combobox';
                if (tag === 'input') {
                    const type = (el.getAttribute('type') || 'text').toLowerCase();
                    if (['button','submit','reset','image'].includes(type)) return 'button';
                    if (type === 'checkbox') return 'checkbox';
                    if (type === 'radio') return 'radio';
                    if (type === 'search') return 'searchbox';
                    return 'textbox';
                }
                return 'generic';
            };
            const nameOf = (el) => {
                const aria = el.getAttribute('aria-label');
                if (aria) return aria;
                const labelled = el.getAttribute('aria-labelledby');
                if (labelled) {
                    const text = labelled.split(/\\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ');
                    if (text.trim()) return text;
                }
                if (el.labels?.length) {
                    const text = Array.from(el.labels).map(label => label.textContent || '').join(' ');
                    if (text.trim()) return text;
                }
                return el.innerText || el.textContent || el.getAttribute('alt') ||
                    el.getAttribute('title') || el.getAttribute('placeholder') || '';
            };
            const out = [];
            for (const el of document.querySelectorAll(selector)) {
                const style = getComputedStyle(el);
                const rect = el.getBoundingClientRect();
                if (style.display === 'none' || style.visibility === 'hidden' ||
                    Number(style.opacity) === 0 || rect.width <= 0 || rect.height <= 0 ||
                    rect.bottom < 0 || rect.right < 0 ||
                    rect.top > innerHeight || rect.left > innerWidth) continue;
                if (el instanceof HTMLInputElement && el.type.toLowerCase() === 'password') continue;
                const name = String(nameOf(el) || '').replace(/\\s+/g, ' ').trim().slice(0, 120);
                if (!name) continue;
                out.push(el);
                if (out.length >= 200) break;
            }
            return out;
        }""", _SEMANTIC_ELEMENT_SELECTOR)
        properties = await node_array_handle.get_properties()
        truncated = sum(1 for key in properties if key.isdigit()) >= 200
        await node_array_handle.dispose()
        node_array_handle = None
        safe_elements: list[dict[str, Any]] = []
        for key in sorted((key for key in properties if key.isdigit()), key=int):
            node_ref = properties[key]
            processed_property_keys.add(key)
            handle = node_ref.as_element()
            if handle is None:
                await node_ref.dispose()
                continue
            try:
                identity = await _semantic_handle_state(handle)
            except Exception:
                await node_ref.dispose()
                continue
            # Each ref keeps the exact node object returned by the same JS
            # evaluation; no later selector/index lookup can substitute a peer.
            if (not identity.get('connected') or not identity.get('visible') or
                    identity.get('password') or identity.get('sensitive') or not identity.get('name')):
                await node_ref.dispose()
                continue
            ref = f"e{len(safe_elements) + 1}"
            href = await handle.get_attribute('href') if identity['role'] == 'link' else None
            href_preview = _semantic_link_preview(page.url, href, allowed)
            safe_item = {
                "ref": ref,
                "role": identity['role'],
                "name": identity['name'],
                "disabled": bool(identity.get('disabled')),
                "untrusted": True,
            }
            if href_preview:
                safe_item["hrefPreview"] = href_preview
            if _is_fillable_semantic_identity(identity):
                safe_item['inputKind'] = identity['inputKind']
            safe_elements.append(safe_item)
            value_digest = None
            if identity.get('inputKind') in ('text', 'search', 'email', 'url', 'tel', 'textarea'):
                try:
                    current_value = await handle.input_value()
                    value_digest = _semantic_value_digest(current_value)
                except Exception:
                    value_digest = None
            ref_handles[ref] = {
                'handle': node_ref,
                'role': identity['role'],
                'name': identity['name'],
                'href': href,
                'hrefPreview': href_preview,
                'inputKind': identity.get('inputKind'),
                'valueDigest': value_digest,
            }
        parsed = urllib.parse.urlparse(validated_url)
        snapshot_id = uuid.uuid4().hex
        _semantic_snapshots[snapshot_id] = {
            'page': page, 'url': page.url, 'origin': f'{parsed.scheme}://{parsed.netloc}',
            'createdAt': time.monotonic(),
            'refs': ref_handles,
        }
        now = time.monotonic()
        for key, value in list(_semantic_snapshots.items()):
            if now - value['createdAt'] > _SEMANTIC_SNAPSHOT_TTL_SECONDS:
                await _dispose_semantic_snapshot(key)
        while len(_semantic_snapshots) > _SEMANTIC_SNAPSHOT_LIMIT:
            oldest = min(_semantic_snapshots, key=lambda key: _semantic_snapshots[key]['createdAt'])
            await _dispose_semantic_snapshot(oldest)
        return {
            "snapshotId": snapshot_id,
            "urlOrigin": f"{parsed.scheme}://{parsed.netloc}" if parsed.scheme in ("http", "https") else "",
            "elements": safe_elements,
            "truncated": truncated,
            "ticketId": req.ticketId,
        }
    except HTTPException:
        if node_array_handle is not None:
            try:
                await node_array_handle.dispose()
            except Exception:
                pass
        for key, node_ref in properties.items():
            if key.isdigit() and key not in processed_property_keys:
                try:
                    await node_ref.dispose()
                except Exception:
                    pass
        for item in ref_handles.values():
            try:
                await item['handle'].dispose()
            except Exception:
                pass
        raise
    except Exception as e:
        if node_array_handle is not None:
            try:
                await node_array_handle.dispose()
            except Exception:
                pass
        for key, node_ref in properties.items():
            if key.isdigit() and key not in processed_property_keys:
                try:
                    await node_ref.dispose()
                except Exception:
                    pass
        for item in ref_handles.values():
            try:
                await item['handle'].dispose()
            except Exception:
                pass
        raise HTTPException(status_code=502, detail=f"snapshot failed: {str(e)[:300]}")


class PageReadRequest(BaseModel):
    allowedDomains: Optional[list[str]] = None
    maxChars: int = Field(default=12000, ge=1000, le=12000)


async def _read_page_locked(req: PageReadRequest) -> dict[str, Any]:
    """Return bounded visible body text only; page text is untrusted data."""
    page = _act_page
    if page is None or page.is_closed() or not page.url or page.url == "about:blank":
        raise HTTPException(status_code=409, detail="no active browser page; navigate before reading")
    allowed = req.allowedDomains or (
        [d.strip() for d in os.environ.get("BROWSER_USE_ALLOWED_DOMAINS", "").split(",") if d.strip()]
        or None
    )
    initial_url = page.url
    validated_url = _check_url(initial_url, allowed)
    try:
        # inner_text returns rendered/visible text, not raw HTML or input values.
        # Editable regions are redacted before any text is returned to the Assistant.
        text = await page.locator("body").inner_text(timeout=5_000)
        if not isinstance(text, str):
            raise ValueError("body text is not a string")
        editable_texts = await page.locator("textarea, select, option, [contenteditable='true']").all_inner_texts()
        for editable in editable_texts:
            candidate = editable.strip() if isinstance(editable, str) else ""
            if candidate:
                text = text.replace(candidate, "[editable content omitted]")
        text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
        text = text.strip()
        if page.is_closed() or page.url != initial_url:
            raise HTTPException(status_code=409, detail="page changed while reading; retry with the current page")
        parsed = urllib.parse.urlparse(validated_url)
        origin = f"{parsed.scheme}://{parsed.netloc}"
        return {
            "urlOrigin": origin,
            "text": text[:req.maxChars],
            "truncated": len(text) > req.maxChars,
        }
    except HTTPException:
        raise
    except Exception:
        # Do not leak page text, selectors, or browser internals in error details.
        raise HTTPException(status_code=502, detail="visible page text could not be read")


@app.post("/read")
async def read_page(req: PageReadRequest) -> dict[str, Any]:
    async with _act_session_lock:
        return await _read_page_locked(req)


@app.post("/snapshot")
async def snapshot(req: SnapshotRequest) -> dict[str, Any]:
    async with _act_session_lock:
        return await _snapshot_locked(req)


class ResolveRefRequest(BaseModel):
    snapshotId: str = Field(min_length=32, max_length=32)
    ref: str = Field(pattern=r"^e\d{1,3}$")
    allowedDomains: Optional[list[str]] = None


async def _resolve_ref_locked(req: ResolveRefRequest) -> dict[str, Any]:
    """Read-only validation of a short-lived semantic element reference."""
    snapshot = _semantic_snapshots.get(req.snapshotId)
    if not snapshot:
        raise HTTPException(status_code=409, detail="snapshot expired or unknown; request a fresh snapshot")
    if time.monotonic() - snapshot['createdAt'] > _SEMANTIC_SNAPSHOT_TTL_SECONDS:
        await _dispose_semantic_snapshot(req.snapshotId)
        raise HTTPException(status_code=409, detail="snapshot expired; request a fresh snapshot")
    page = snapshot['page']
    if page is not _act_page or page.is_closed() or page.url != snapshot['url']:
        await _dispose_semantic_snapshot(req.snapshotId)
        raise HTTPException(status_code=409, detail="page changed; request a fresh snapshot")
    allowed = req.allowedDomains or ([d.strip() for d in os.environ.get('BROWSER_USE_ALLOWED_DOMAINS', '').split(',') if d.strip()] or None)
    _check_url(page.url, allowed)
    item = snapshot['refs'].get(req.ref)
    if not item:
        raise HTTPException(status_code=404, detail="unknown element ref in this snapshot")
    try:
        node_ref = item['handle']
        handle = node_ref.as_element()
        if handle is None:
            await _dispose_semantic_snapshot(req.snapshotId)
            raise HTTPException(status_code=409, detail="original DOM element handle is no longer available")
        identity = await _semantic_handle_state(handle)
        if not identity.get('connected'):
            await _dispose_semantic_snapshot(req.snapshotId)
            raise HTTPException(status_code=409, detail="original DOM element was detached; request a fresh snapshot")
        if identity.get('role') != item['role'] or identity.get('name') != item['name']:
            await _dispose_semantic_snapshot(req.snapshotId)
            raise HTTPException(status_code=409, detail="original DOM element identity changed; request a fresh snapshot")
        if not identity.get('visible') or identity.get('disabled') or not await handle.is_enabled():
            raise HTTPException(status_code=409, detail="original DOM element is not currently visible and enabled")
        return {"snapshotId": req.snapshotId, "ref": req.ref, "role": item["role"], "name": item["name"], "valid": True}
    except HTTPException:
        raise
    except Exception as e:
        await _dispose_semantic_snapshot(req.snapshotId)
        raise HTTPException(status_code=409, detail=f"original DOM element could not be validated: {str(e)[:160]}")

@app.post("/resolve")
async def resolve_ref(req: ResolveRefRequest) -> dict[str, Any]:
    async with _act_session_lock:
        return await _resolve_ref_locked(req)





class SemanticClickRequest(BaseModel):
    snapshotId: str = Field(min_length=32, max_length=32)
    ref: str = Field(pattern=r"^e\d{1,3}$")
    expectedRole: str = Field(min_length=1, max_length=32)
    expectedName: str = Field(min_length=1, max_length=120)
    expectedOrigin: str = Field(min_length=8, max_length=256)
    expectedHrefPreview: str = Field(min_length=8, max_length=256)
    allowedDomains: Optional[list[str]] = None
    ticketId: Optional[str] = Field(default=None, max_length=120)


async def _click_semantic_locked(req: SemanticClickRequest) -> dict[str, Any]:
    snapshot = _semantic_snapshots.get(req.snapshotId)
    if not snapshot:
        raise HTTPException(status_code=409, detail="snapshot expired or unknown; request a fresh snapshot")
    if time.monotonic() - snapshot['createdAt'] > _SEMANTIC_SNAPSHOT_TTL_SECONDS:
        await _dispose_semantic_snapshot(req.snapshotId)
        raise HTTPException(status_code=409, detail="snapshot expired; request a fresh snapshot")
    page = snapshot['page']
    if page is not _act_page or page.is_closed() or page.url != snapshot['url']:
        await _dispose_semantic_snapshot(req.snapshotId)
        raise HTTPException(status_code=409, detail="page changed; request a fresh snapshot")
    allowed = req.allowedDomains or ([d.strip() for d in os.environ.get('BROWSER_USE_ALLOWED_DOMAINS', '').split(',') if d.strip()] or None)
    _check_url(page.url, allowed)
    item = snapshot['refs'].get(req.ref)
    if not item:
        raise HTTPException(status_code=404, detail="unknown semantic ref")
    if (item['role'] != req.expectedRole or item['name'] != req.expectedName or
            snapshot['origin'] != req.expectedOrigin or item.get('hrefPreview') != req.expectedHrefPreview):
        raise HTTPException(status_code=409, detail="approved target, destination, or origin does not match the snapshot ref")
    node_ref = item['handle']
    handle = node_ref.as_element()
    if handle is None:
        await _dispose_semantic_snapshot(req.snapshotId)
        raise HTTPException(status_code=409, detail="original DOM element handle is no longer available")
    try:
        identity = await _semantic_handle_state(handle)
        if not identity.get('connected') or identity.get('role') != item['role'] or identity.get('name') != item['name']:
            await _dispose_semantic_snapshot(req.snapshotId)
            raise HTTPException(status_code=409, detail="original DOM element identity changed; request a fresh snapshot")
        if not identity.get('visible') or identity.get('disabled') or not await handle.is_enabled():
            raise HTTPException(status_code=409, detail="original DOM element is not currently visible and enabled")
        # First increment deliberately supports same-origin anchor navigation only.
        # Buttons, form submits, downloads, popups and arbitrary page mutations remain disabled.
        if identity.get('role') != 'link':
            raise HTTPException(status_code=403, detail="only semantic links can be activated in this browser-control stage")
        href = await handle.get_attribute('href')
        if href != item.get('href'):
            raise HTTPException(status_code=409, detail="link destination changed after the snapshot")
        target = (await handle.get_attribute('target') or '').strip().lower()
        download = await handle.get_attribute('download')
        if not href or target == '_blank' or download is not None:
            raise HTTPException(status_code=403, detail="popup, download, or non-navigational links are not enabled")
        target_url = urllib.parse.urljoin(page.url, href)
        validated_target = _check_url(target_url, allowed)
        if _semantic_link_preview(page.url, href, allowed) != req.expectedHrefPreview:
            raise HTTPException(status_code=409, detail="link destination changed after approval")
        target_parsed = urllib.parse.urlparse(validated_target)
        origin = f"{target_parsed.scheme}://{target_parsed.netloc}"
        if origin != snapshot['origin']:
            raise HTTPException(status_code=403, detail="cross-origin link navigation is not enabled")
        risk_text = urllib.parse.unquote(f"{identity.get('name', '')} {validated_target}").lower()
        if _is_restricted_browser_target(risk_text):
            raise HTTPException(status_code=403, detail="potentially destructive or transactional link is blocked")
        async def guard_main_frame_navigation(route):
            request = route.request
            try:
                candidate = _check_url(request.url, allowed)
                if request.is_navigation_request() and request.frame == page.main_frame:
                    parsed = urllib.parse.urlparse(candidate)
                    candidate_origin = f"{parsed.scheme}://{parsed.netloc}"
                    if candidate_origin != snapshot['origin']:
                        await route.abort()
                        return
            except HTTPException:
                await route.abort()
                return
            await route.continue_()
        await page.route("**/*", guard_main_frame_navigation)
        try:
            await handle.click(timeout=NAV_TIMEOUT_MS)
            try:
                await page.wait_for_load_state("domcontentloaded", timeout=5_000)
            except Exception:
                pass
        finally:
            await page.unroute("**/*", guard_main_frame_navigation)
        _check_url(page.url, allowed)
        current = urllib.parse.urlparse(page.url)
        current_origin = f"{current.scheme}://{current.netloc}"
        if current_origin != snapshot['origin']:
            raise HTTPException(status_code=403, detail="navigation left the approved origin")
        shot = _compact_shot(await page.screenshot(full_page=False))
        await _dispose_semantic_snapshot(req.snapshotId)
        return {"ok": True, "output": f"Activated same-origin link {req.ref}; current origin {current_origin}", "screenshot": shot, "ticketId": req.ticketId}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=409, detail=f"semantic link activation failed: {str(e)[:160]}")


class SemanticFillRequest(BaseModel):
    snapshotId: str = Field(min_length=32, max_length=32)
    ref: str = Field(pattern=r"^e\d{1,3}$")
    expectedRole: str = Field(pattern=r"^(?:textbox|searchbox)$")
    expectedName: str = Field(min_length=1, max_length=120)
    expectedOrigin: str = Field(min_length=8, max_length=256)
    expectedInputKind: str = Field(pattern=r"^(?:text|search|email|url|tel|textarea)$")
    value: str = Field(max_length=2000)
    allowedDomains: Optional[list[str]] = None
    ticketId: Optional[str] = Field(default=None, max_length=120)


async def _fill_semantic_locked(req: SemanticFillRequest) -> dict[str, Any]:
    snapshot = _semantic_snapshots.get(req.snapshotId)
    if not snapshot:
        raise HTTPException(status_code=409, detail="snapshot expired or unknown; request a fresh snapshot")
    if time.monotonic() - snapshot['createdAt'] > _SEMANTIC_SNAPSHOT_TTL_SECONDS:
        await _dispose_semantic_snapshot(req.snapshotId)
        raise HTTPException(status_code=409, detail="snapshot expired; request a fresh snapshot")
    page = snapshot['page']
    if page is not _act_page or page.is_closed() or page.url != snapshot['url']:
        await _dispose_semantic_snapshot(req.snapshotId)
        raise HTTPException(status_code=409, detail="page changed; request a fresh snapshot")
    allowed = req.allowedDomains or ([d.strip() for d in os.environ.get('BROWSER_USE_ALLOWED_DOMAINS', '').split(',') if d.strip()] or None)
    _check_url(page.url, allowed)
    item = snapshot['refs'].get(req.ref)
    if not item:
        raise HTTPException(status_code=404, detail="unknown semantic ref")
    if (item['role'] != req.expectedRole or item['name'] != req.expectedName or
            snapshot['origin'] != req.expectedOrigin or item.get('inputKind') != req.expectedInputKind):
        raise HTTPException(status_code=409, detail="approved field identity or type does not match the snapshot ref")
    handle = item['handle'].as_element()
    if handle is None:
        await _dispose_semantic_snapshot(req.snapshotId)
        raise HTTPException(status_code=409, detail="original field element is no longer available")
    try:
        identity = await _semantic_handle_state(handle)
        if (not identity.get('connected') or identity.get('role') != item['role'] or
                identity.get('name') != item['name'] or identity.get('inputKind') != req.expectedInputKind):
            await _dispose_semantic_snapshot(req.snapshotId)
            raise HTTPException(status_code=409, detail="original field identity or type changed; request a fresh snapshot")
        if (identity.get('sensitive') or identity.get('password') or identity.get('readOnly') or
                not identity.get('visible') or identity.get('disabled') or not await handle.is_enabled()):
            raise HTTPException(status_code=403, detail="sensitive, read-only, disabled, or hidden fields cannot be filled")
        # Refuse to overwrite a field that changed after the snapshot/approval context.
        # Store only a digest, never the prior field value in the semantic registry.
        expected_digest = item.get('valueDigest')
        if not isinstance(expected_digest, str):
            raise HTTPException(status_code=409, detail="field value state was unavailable; request a fresh snapshot")
        current_value = await handle.input_value()
        current_digest = _semantic_value_digest(current_value)
        if current_digest != expected_digest:
            await _dispose_semantic_snapshot(req.snapshotId)
            raise HTTPException(status_code=409, detail="field value changed since the snapshot; request a fresh snapshot")
        # Playwright fill changes only the value; it does not submit the form.
        # Page input handlers may still run, so each fill is separately approved.
        await handle.fill(req.value, timeout=NAV_TIMEOUT_MS)
        matches = await handle.evaluate("(el, expected) => el.value === expected", req.value)
        if not matches:
            raise HTTPException(status_code=409, detail="field value could not be verified after fill")
        await _dispose_semantic_snapshot(req.snapshotId)
        try:
            screenshot = await _compact_shot(page)
        except Exception:
            screenshot = None
        return {
            "ok": True,
            "output": f"Filled {req.expectedRole} '{req.expectedName}' ({req.expectedInputKind}, {len(req.value)} characters); form was not submitted",
            "screenshot": screenshot,
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail="semantic field fill failed; request a fresh snapshot and retry if appropriate") from exc


# B6.7: bounded process-local operation status; never stores payloads or results.
# Operation IDs provide dedupe/reconciliation only; they are not approval grants.
# The signed execution-envelope verifier remains a separate, not-yet-wired boundary.
# Missing entries are UNKNOWN, including after restart; never proof of non-execution.
_browser_operations: dict[str, str] = {}
_BROWSER_OPERATION_LIMIT = 256


def _valid_operation_id(operation_id: str) -> bool:
    return len(operation_id) == 32 and all(c in "0123456789abcdef" for c in operation_id)


def _begin_browser_operation(request: Request) -> str:
    operation_id = request.headers.get("x-browser-operation-id")
    if operation_id is None:
        raise HTTPException(status_code=428, detail="X-Browser-Operation-Id is required for browser mutations")
    if not _valid_operation_id(operation_id):
        raise HTTPException(status_code=422, detail="invalid browser operation id")
    if operation_id in _browser_operations:
        raise HTTPException(status_code=409, detail="browser operation id already used")
    if len(_browser_operations) >= _BROWSER_OPERATION_LIMIT:
        raise HTTPException(status_code=503, detail="browser operation ledger full")
    _browser_operations[operation_id] = "queued"
    return operation_id


@app.get("/operation/{operation_id}")
async def browser_operation_status(operation_id: str) -> dict[str, Any]:
    if not _valid_operation_id(operation_id):
        raise HTTPException(status_code=422, detail="invalid browser operation id")
    return {"operationId": operation_id, "status": _browser_operations.get(operation_id, "unknown")}


async def _run_browser_operation(request: Request, execute: Any) -> dict[str, Any]:
    operation_id = _begin_browser_operation(request)
    try:
        async with _act_session_lock:
            if await request.is_disconnected():
                if operation_id:
                    _browser_operations[operation_id] = "not_started"
                raise HTTPException(status_code=499, detail="client disconnected before browser action")
            if operation_id:
                _browser_operations[operation_id] = "running"
            result = await execute()
            if operation_id:
                _browser_operations[operation_id] = "completed"
            return result
    except BaseException:
        if operation_id and _browser_operations.get(operation_id) == "queued":
            _browser_operations[operation_id] = "not_started"
        elif operation_id and _browser_operations.get(operation_id) == "running":
            _browser_operations[operation_id] = "uncertain"
        raise


@app.post("/fill")
async def fill_semantic(req: SemanticFillRequest, request: Request) -> dict[str, Any]:
    return await _run_browser_operation(request, lambda: _fill_semantic_locked(req))


@app.post("/click")
async def click_semantic(req: SemanticClickRequest, request: Request) -> dict[str, Any]:
    return await _run_browser_operation(request, lambda: _click_semantic_locked(req))


async def _act_locked(req: ActRequest) -> dict[str, Any]:
    action = req.action.strip().lower()
    if action not in ACT_ACTIONS:
        raise HTTPException(status_code=422, detail=f"unknown action: {req.action[:64]}")
    allowed = req.allowedDomains or (
        [d.strip() for d in os.environ.get("BROWSER_USE_ALLOWED_DOMAINS", "").split(",") if d.strip()]
        or None
    )
    width = req.displayWidthPx or ACT_VIEWPORT_W
    height = req.displayHeightPx or ACT_VIEWPORT_H
    page = await _ensure_act_page(width, height)

    output: str = action
    try:
        if action == "screenshot":
            output = f"screenshot {width}x{height}"
        elif action == "goto":
            if not req.url:
                raise HTTPException(status_code=422, detail="goto: url is required")
            target = _check_url(req.url, allowed)
            if _is_restricted_browser_target(urllib.parse.unquote(target)):
                raise HTTPException(status_code=403, detail="potentially destructive or transactional navigation is blocked")

            async def _guard_navigation_request(route):
                await _guard_browser_request(route, allowed)

            # Guard every request (including redirects and subresources), then
            # verify the final document URL before reporting navigation success.
            await page.route("**/*", _guard_navigation_request)
            try:
                resp = await page.goto(target, wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
                _check_url(page.url, allowed)
            finally:
                await page.unroute("**/*", _guard_navigation_request)
            output = f"goto {target} (http {resp.status if resp else '?'})"
        elif action == "mouse_move":
            x, y = _act_coord(req.coordinate, width, height, "coordinate")
            await page.mouse.move(x, y)
            output = f"mouse_move [{x}, {y}]"
        elif action in ("left_click", "right_click", "middle_click"):
            x, y = _act_coord(req.coordinate, width, height, "coordinate")
            button = {"left_click": "left", "right_click": "right", "middle_click": "middle"}[action]
            await page.mouse.click(x, y, button=button)
            output = f"{action} [{x}, {y}]"
        elif action == "double_click":
            x, y = _act_coord(req.coordinate, width, height, "coordinate")
            await page.mouse.dblclick(x, y)
            output = f"double_click [{x}, {y}]"
        elif action == "triple_click":
            x, y = _act_coord(req.coordinate, width, height, "coordinate")
            await page.mouse.click(x, y, click_count=3)
            output = f"triple_click [{x}, {y}]"
        elif action == "left_click_drag":
            sx, sy = _act_coord(req.start_coordinate, width, height, "start_coordinate")
            x, y = _act_coord(req.coordinate, width, height, "coordinate")
            await page.mouse.move(sx, sy)
            await page.mouse.down()
            try:
                await page.mouse.move(x, y, steps=12)
            finally:
                await page.mouse.up()
            output = f"left_click_drag [{sx}, {sy}] -> [{x}, {y}]"
        elif action == "left_mouse_down":
            await page.mouse.down()
        elif action == "left_mouse_up":
            await page.mouse.up()
        elif action == "scroll":
            direction = (req.scroll_direction or "down").lower()
            if direction not in ("up", "down", "left", "right"):
                raise HTTPException(status_code=422, detail="scroll_direction must be up|down|left|right")
            amount = req.scroll_amount or 3
            if req.coordinate is not None:
                x, y = _act_coord(req.coordinate, width, height, "coordinate")
                await page.mouse.move(x, y)
            dx, dy = 0, 0
            if direction == "down":
                dy = 120 * amount
            elif direction == "up":
                dy = -120 * amount
            elif direction == "right":
                dx = 120 * amount
            else:
                dx = -120 * amount
            await page.mouse.wheel(dx, dy)
            output = f"scroll {direction} x{amount}"
        elif action == "type":
            if not req.text:
                raise HTTPException(status_code=422, detail="type: text is required")
            if req.coordinate is not None:
                x, y = _act_coord(req.coordinate, width, height, "coordinate")
                await page.mouse.click(x, y)
            if req.clear_before_typing:
                await page.keyboard.press("Control+a")
                await page.keyboard.press("Backspace")
            await page.keyboard.type(req.text)
            if req.press_enter:
                await page.keyboard.press("Enter")
            output = f"typed {len(req.text)} chars"
        elif action == "go_forward":
            try:
                await page.go_forward(wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
            except Exception:
                pass  # некуда идти вперёд — не ошибка задачи
            output = f"go_forward {page.url[:200]}"
        elif action == "go_back":
            try:
                await page.go_back(wait_until="domcontentloaded", timeout=NAV_TIMEOUT_MS)
            except Exception:
                pass
            output = f"go_back {page.url[:200]}"
        elif action == "key":
            await page.keyboard.press(_act_key_name(req.text or ""))
            output = f"key {req.text}"
        elif action == "hold_key":
            key = _act_key_name(req.text or "")
            await page.keyboard.down(key)
            try:
                await asyncio.sleep(min((req.duration_ms or 500) / 1000.0, ACT_WAIT_MAX_MS / 1000.0))
            finally:
                await page.keyboard.up(key)
            output = f"hold_key {key}"
        elif action == "wait":
            await page.wait_for_timeout(min(req.duration_ms if req.duration_ms is not None else 1000, ACT_WAIT_MAX_MS))
            output = "waited"
        shot = _compact_shot(await page.screenshot(full_page=False))
        return {"screenshot": shot, "output": output, "ticketId": req.ticketId}
    except HTTPException:
        raise
    except Exception as e:
        # Action-level ошибка: loop получит error + следующий скриншот и решит сам.
        try:
            shot = _compact_shot(await page.screenshot(full_page=False))
        except Exception:
            shot = None
        return {"screenshot": shot, "output": output, "error": str(e)[:500], "ticketId": req.ticketId}


@app.post("/act")
async def act(req: ActRequest, request: Request) -> dict[str, Any]:
    return await _run_browser_operation(request, lambda: _act_locked(req))
