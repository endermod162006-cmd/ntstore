"""Politeness, robots.txt enforcement, rate limiting, retries, and block detection."""

from __future__ import annotations

import logging
import random
import re
import threading
import time
from typing import Any
from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser

import requests

logger = logging.getLogger("product_scraper.politeness")

CAPTCHA_MARKERS: tuple[re.Pattern[str], ...] = (
    re.compile(r"cf-turnstile|challenges\.cloudflare\.com|/cdn-cgi/challenge", re.IGNORECASE),
    re.compile(r"g-recaptcha|hcaptcha\.com|recaptcha/api\.js", re.IGNORECASE),
    re.compile(r"verify you are human|just a moment\.\.\.|enable javascript and cookies to continue", re.IGNORECASE),
)

TRANSIENT_STATUS_CODES = {500, 502, 503, 504, 408}
BLOCKED_STATUS_CODES = {403, 429}


class ShopBlockedError(RuntimeError):
    """Raised immediately when a target returns 403, 429, or a CAPTCHA challenge."""

    def __init__(self, url: str, reason: str, status_code: int | None = None):
        super().__init__(reason)
        self.url = url
        self.reason = reason
        self.status_code = status_code


class RobotsCache:
    """Fetches, caches, and evaluates robots.txt directives per origin."""

    def __init__(self, session: requests.Session, user_agent: str, timeout: int = 15, enabled: bool = True):
        self.session = session
        self.user_agent = user_agent
        self.timeout = timeout
        self.enabled = enabled
        self._lock = threading.Lock()
        self._parsers: dict[str, RobotFileParser | None] = {}
        self._crawl_delays: dict[str, float] = {}

    def _origin(self, url: str) -> str:
        parsed = urlparse(url)
        return f"{parsed.scheme}://{parsed.netloc}"

    def _ensure_loaded(self, url: str) -> tuple[RobotFileParser | None, float]:
        origin = self._origin(url)
        with self._lock:
            if origin in self._parsers:
                return self._parsers[origin], self._crawl_delays.get(origin, 0.0)

        robots_url = f"{origin}/robots.txt"
        parser = RobotFileParser()
        parser.set_url(robots_url)
        crawl_delay = 0.0

        try:
            response = self.session.get(
                robots_url,
                headers={"User-Agent": self.user_agent},
                timeout=self.timeout,
            )
            if response.status_code in BLOCKED_STATUS_CODES:
                raise ShopBlockedError(
                    robots_url,
                    f"Truy cập robots.txt bị từ chối với mã {response.status_code}; dừng shop ngay.",
                    status_code=response.status_code,
                )
            if response.status_code == 200 and response.text:
                lines = response.text.splitlines()
                parser.parse(lines)
                delay = parser.crawl_delay(self.user_agent) or parser.crawl_delay("*")
                if delay is not None:
                    crawl_delay = float(delay)
                logger.info("Đã nạp robots.txt tại %s (crawl-delay=%.1fs)", robots_url, crawl_delay)
            else:
                parser = None
        except ShopBlockedError:
            raise
        except requests.RequestException as exc:
            logger.warning("Không đọc được robots.txt tại %s (%s); tiếp tục cẩn trọng.", robots_url, exc)
            parser = None

        with self._lock:
            self._parsers[origin] = parser
            self._crawl_delays[origin] = crawl_delay
        return parser, crawl_delay

    def check(self, url: str) -> tuple[bool, float]:
        if not self.enabled:
            return True, 0.0
        parser, crawl_delay = self._ensure_loaded(url)
        if parser is None:
            return True, crawl_delay
        return bool(parser.can_fetch(self.user_agent, url)), crawl_delay


def contains_captcha_challenge(response: requests.Response) -> bool:
    content_type = str(response.headers.get("Content-Type", "")).lower()
    if "html" not in content_type and "text" not in content_type:
        return False
    snippet = response.text[:16000] if response.text else ""
    return any(pattern.search(snippet) for pattern in CAPTCHA_MARKERS)


class PoliteHttpClient:
    """Thread-safe polite HTTP fetcher respecting robots.txt, delays, retries, and hard block stops."""

    def __init__(self, politeness_cfg: dict[str, Any] | None = None):
        cfg = politeness_cfg or {}
        self.user_agent = str(
            cfg.get("user_agent") or "TClothesDemoCatalogBot/1.0 (+educational-demo; respectful-crawler)"
        )
        self.delay_min = max(0.0, float(cfg.get("delay_min_seconds", 1.0)))
        self.delay_max = max(self.delay_min, float(cfg.get("delay_max_seconds", 3.0)))
        self.timeout = int(cfg.get("request_timeout_seconds", 20))
        self.max_retries = max(0, int(cfg.get("max_retries", 3)))
        self.backoff_base = max(0.5, float(cfg.get("backoff_base_seconds", 2.0)))
        self.respect_robots = bool(cfg.get("respect_robots_txt", True))

        self.session = requests.Session()
        self.session.headers.update(
            {
                "User-Agent": self.user_agent,
                "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.7",
            }
        )
        self.robots = RobotsCache(
            session=self.session,
            user_agent=self.user_agent,
            timeout=self.timeout,
            enabled=self.respect_robots,
        )
        self._domain_locks: dict[str, threading.Lock] = {}
        self._last_request_at: dict[str, float] = {}
        self._global_lock = threading.Lock()

    def _get_domain_lock(self, netloc: str) -> threading.Lock:
        with self._global_lock:
            lock = self._domain_locks.get(netloc)
            if lock is None:
                lock = threading.Lock()
                self._domain_locks[netloc] = lock
            return lock

    def _wait_politely(self, url: str, crawl_delay: float) -> None:
        netloc = urlparse(url).netloc
        lock = self._get_domain_lock(netloc)
        with lock:
            target_delay = max(crawl_delay, random.uniform(self.delay_min, self.delay_max))
            last_at = self._last_request_at.get(netloc)
            if last_at is not None:
                elapsed = time.monotonic() - last_at
                remaining = target_delay - elapsed
                if remaining > 0:
                    time.sleep(remaining)
            self._last_request_at[netloc] = time.monotonic()

    def is_allowed(self, url: str) -> bool:
        allowed, _ = self.robots.check(url)
        return allowed

    def get(self, url: str, *, accept: str | None = None, check_captcha: bool = True) -> requests.Response | None:
        """
        Perform a polite GET request.
        Returns None if blocked by robots.txt or non-200 recoverable client error (e.g. 404).
        Raises ShopBlockedError immediately on 403/429 or CAPTCHA without retrying.
        """
        allowed, crawl_delay = self.robots.check(url)
        if not allowed:
            logger.info("Bỏ qua URL bị cấm trong robots.txt: %s", url)
            return None

        headers = {}
        if accept:
            headers["Accept"] = accept

        last_exc: Exception | None = None
        for attempt in range(self.max_retries + 1):
            self._wait_politely(url, crawl_delay)
            try:
                response = self.session.get(url, headers=headers, timeout=self.timeout)
            except requests.RequestException as exc:
                last_exc = exc
                if attempt < self.max_retries:
                    sleep_for = self.backoff_base * (2 ** attempt) + random.uniform(0.1, 0.6)
                    logger.warning("Lỗi mạng khi gọi %s (%s), thử lại sau %.1fs...", url, exc, sleep_for)
                    time.sleep(sleep_for)
                    continue
                logger.warning("Bỏ qua %s sau %d lần thử lỗi mạng: %s", url, self.max_retries + 1, exc)
                return None

            if response.status_code in BLOCKED_STATUS_CODES:
                raise ShopBlockedError(
                    url,
                    f"Dừng shop do gặp HTTP {response.status_code} tại {url}.",
                    status_code=response.status_code,
                )

            if check_captcha and contains_captcha_challenge(response):
                raise ShopBlockedError(
                    url,
                    f"Dừng shop do phát hiện trang kiểm tra chống bot / CAPTCHA tại {url}.",
                    status_code=response.status_code,
                )

            if response.status_code in TRANSIENT_STATUS_CODES:
                if attempt < self.max_retries:
                    sleep_for = self.backoff_base * (2 ** attempt) + random.uniform(0.1, 0.8)
                    logger.warning("Server trả HTTP %d tại %s, đợi %.1fs thử lại...", response.status_code, url, sleep_for)
                    time.sleep(sleep_for)
                    continue
                return None

            content_type = str(response.headers.get("Content-Type", "")).lower()
            if "charset=" not in content_type and any(t in content_type for t in ("html", "xml", "json", "text")):
                try:
                    response.content.decode("utf-8")
                    response.encoding = "utf-8"
                except UnicodeDecodeError:
                    response.encoding = response.apparent_encoding or "utf-8"

            return response

        if last_exc:
            logger.warning("Không thể tải %s: %s", url, last_exc)
        return None
