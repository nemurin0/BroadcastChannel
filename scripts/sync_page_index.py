from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone, tzinfo
from pathlib import Path
from typing import Any

try:
    from zoneinfo import ZoneInfo
except Exception:  # pragma: no cover
    ZoneInfo = None  # type: ignore[assignment]

PAGE_SIZE = 20
HEAD_LIMIT = 200
BASE_HEAD_PAGES = HEAD_LIMIT // PAGE_SIZE
INDEX_PATH = Path("public/page-index.json")
STATE_PATH = Path("data/page-index-state.json")
WRANGLER_PATH = Path("wrangler.jsonc")

MAX_FETCH_PAGES = 30
REQUEST_INTERVAL_SECONDS = 0.2
BACKFILL_WORKERS = 6
BACKFILL_TIMEOUT_SECONDS = 20
BACKFILL_RETRIES = 2

KV_PUBLIC_KEY = "page-index:public"
KV_STATE_KEY = "page-index:state"
DEFAULT_TIMEZONE = "Asia/Shanghai"

POST_ID_RE = re.compile(r'data-post="[^/"]+/(\d+)"')
DATE_LINK_TIME_RE = re.compile(r'tgme_widget_message_date[\s\S]{0,600}?<time[^>]+datetime="([^"]+)"', re.I)
ANY_TIME_RE = re.compile(r'<time[^>]+datetime="([^"]+)"', re.I)
KV_ID_RE = re.compile(r'"binding"\s*:\s*"(?:PAGE_INDEX_KV|SESSION)"[^}]*?"id"\s*:\s*"([a-f0-9]+)"', re.S)


def get_index_timezone() -> tuple[str, tzinfo]:
    name = (os.environ.get("INDEX_TIMEZONE") or os.environ.get("TIMEZONE") or DEFAULT_TIMEZONE).strip() or DEFAULT_TIMEZONE
    if ZoneInfo is not None:
        try:
            return name, ZoneInfo(name)
        except Exception:
            pass
    # Safe fallback to UTC+8 when tzdata is unavailable.
    return "UTC+8", timezone(timedelta(hours=8))


def parse_local_date(raw_iso: str, tz: tzinfo) -> tuple[str, str]:
    """Convert Telegram ISO timestamp (usually UTC) to local (ym, ymd)."""
    text = (raw_iso or "").strip()
    if not text:
        return "unknown", ""
    try:
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        dt = datetime.fromisoformat(text)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        local_dt = dt.astimezone(tz)
        ymd = local_dt.strftime("%Y-%m-%d")
        return ymd[:7], ymd
    except ValueError:
        m_ymd = re.match(r"(\d{4}-\d{2}-\d{2})", text)
        if m_ymd:
            ymd = m_ymd.group(1)
            return ymd[:7], ymd
        m_ym = re.match(r"(\d{4}-\d{2})", text)
        return (m_ym.group(1), "") if m_ym else ("unknown", "")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def get_channel() -> str:
    raw = (os.environ.get("CHANNEL") or os.environ.get("TELEGRAM_CHANNEL") or "").strip()
    raw = re.sub(r"^https?://(?:t\.me|telegram\.me|telegram\.dog)/(?:s/)?", "", raw)
    raw = raw.lstrip("@").split("/")[0].split("?")[0].strip()
    if not raw or raw == "你的频道英文名":
        print("Error: 未配置有效的频道英文名，请检查 workflow 中的 CHANNEL 变量。", file=sys.stderr)
        sys.exit(1)
    return raw


def detect_kv_namespace_id() -> str:
    env_id = (os.environ.get("CLOUDFLARE_KV_NAMESPACE_ID") or "").strip()
    if env_id:
        return env_id
    if WRANGLER_PATH.exists():
        text = WRANGLER_PATH.read_text(encoding="utf-8", errors="ignore")
        m = KV_ID_RE.search(text)
        if m:
            return m.group(1)
    return ""


class CloudflareKvClient:
    def __init__(self, account_id: str, namespace_id: str, api_token: str) -> None:
        self.base_url = (
            f"https://api.cloudflare.com/client/v4/accounts/{account_id}"
            f"/storage/kv/namespaces/{namespace_id}/values"
        )
        self.api_token = api_token

    def get_json(self, key: str) -> dict[str, Any] | None:
        url = f"{self.base_url}/{urllib.parse.quote(key, safe='')}"
        req = urllib.request.Request(
            url,
            headers={"Authorization": f"Bearer {self.api_token}"},
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                raw = resp.read().decode("utf-8", errors="ignore")
                parsed = json.loads(raw)
                return parsed if isinstance(parsed, dict) else None
        except urllib.error.HTTPError as err:
            if err.code == 404:
                return None
            raise RuntimeError(f"读取 Cloudflare KV ({key}) 失败: HTTP {err.code}") from err

    def put_json(self, key: str, payload: dict[str, Any]) -> None:
        url = f"{self.base_url}/{urllib.parse.quote(key, safe='')}"
        body = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=body,
            headers={
                "Authorization": f"Bearer {self.api_token}",
                "Content-Type": "application/json",
            },
            method="PUT",
        )
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                if resp.status >= 300:
                    raise RuntimeError(f"写入 Cloudflare KV ({key}) 失败: HTTP {resp.status}")
        except urllib.error.HTTPError as err:
            detail = err.read().decode("utf-8", errors="ignore")[:300]
            raise RuntimeError(f"写入 Cloudflare KV ({key}) 失败: HTTP {err.code} {detail}") from err


def parse_page_posts(html: str, tz: tzinfo | None = None) -> list[dict[str, Any]]:
    if tz is None:
        _, tz = get_index_timezone()
    chunks = html.split('<div class="tgme_widget_message_wrap')
    items: list[dict[str, Any]] = []
    for chunk in chunks[1:]:
        m_id = POST_ID_RE.search(chunk)
        if not m_id:
            continue
        m_dt = DATE_LINK_TIME_RE.search(chunk) or ANY_TIME_RE.search(chunk)
        raw_dt = m_dt.group(1) if m_dt else ""
        ym, ymd = parse_local_date(raw_dt, tz)
        entry: dict[str, Any] = {"id": int(m_id.group(1)), "ym": ym}
        if ymd:
            entry["ymd"] = ymd
        if raw_dt:
            entry["dt"] = raw_dt
        items.append(entry)
    return items


def fetch_page_posts(
    channel: str,
    before: int | None = None,
    timeout: int = BACKFILL_TIMEOUT_SECONDS,
    tz: tzinfo | None = None,
) -> list[dict[str, Any]]:
    last_err: Exception | None = None
    for host in ("t.me", "telegram.me"):
        url = f"https://{host}/s/{channel}"
        if before:
            url += f"?before={before}"
        req = urllib.request.Request(
            url,
            headers={
                "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                "Accept-Language": "en-US,en;q=0.9",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                html = resp.read().decode("utf-8", errors="ignore")
            return parse_page_posts(html, tz=tz)
        except Exception as err:
            last_err = err
    raise RuntimeError(f"抓取频道页面失败: {last_err}")


def state_head_id(state: dict[str, Any] | None) -> int:
    if not isinstance(state, dict):
        return -1
    head = state.get("head")
    if isinstance(head, list) and head and isinstance(head[0], dict) and "id" in head[0]:
        return int(head[0]["id"])
    return -1


def normalize_head(raw_head: list[dict[str, Any]]) -> list[dict[str, Any]]:
    dedup: dict[int, dict[str, Any]] = {}
    for item in raw_head:
        if not isinstance(item, dict) or "id" not in item:
            continue
        pid = int(item["id"])
        ym = str(item.get("ym") or "unknown")
        ymd = str(item.get("ymd") or "")
        if ymd and ym == "unknown":
            ym = ymd[:7]
        entry: dict[str, Any] = {"id": pid, "ym": ym}
        if ymd:
            entry["ymd"] = ymd
        existing = dedup.get(pid)
        if existing is None or (ymd and not existing.get("ymd")):
            dedup[pid] = entry
    return sorted(dedup.values(), key=lambda x: x["id"], reverse=True)


def compute_page_anchors(pages: list[tuple[int, list[dict[str, Any]]]]) -> tuple[dict[str, int], dict[str, int]]:
    """
    Pick the best page for each month (ym) and day (ymd), ordered newest->oldest.

    Rule:
      1. Prefer the FIRST (newest) page whose TOP (newest) post belongs to that day/month,
         so jumping lands directly on that date instead of the tail of the next day.
      2. Fall back to the first page that contains any post of that day/month
         (covers quiet days with only a few posts inside one page).
    """
    month_top: dict[str, int] = {}
    month_any: dict[str, int] = {}
    day_top: dict[str, int] = {}
    day_any: dict[str, int] = {}

    for page_num, items in sorted(pages, key=lambda pair: pair[0]):
        if not items:
            continue
        ordered = sorted(items, key=lambda x: x["id"], reverse=True)
        top = ordered[0]
        top_ym = str(top.get("ym") or "unknown")
        top_ymd = str(top.get("ymd") or "")
        if top_ym != "unknown" and top_ym not in month_top:
            month_top[top_ym] = page_num
        if top_ymd and top_ymd not in day_top:
            day_top[top_ymd] = page_num

        for item in ordered:
            ym = str(item.get("ym") or "unknown")
            ymd = str(item.get("ymd") or "")
            if ym != "unknown" and ym not in month_any:
                month_any[ym] = page_num
            if ymd and ymd not in day_any:
                day_any[ymd] = page_num

    months = {**month_any, **month_top}
    days = {**day_any, **day_top}
    return months, days


def build_public_index(
    head: list[dict[str, Any]],
    tail_cursors: list[int],
    tail_months: dict[str, int],
    tail_days: dict[str, int],
    total_posts: int,
    updated_at: str | None = None,
    source: str = "kv",
    tz_name: str = DEFAULT_TIMEZONE,
) -> dict[str, Any]:
    """Build slim public page index with zero skipped posts across the head/tail seam."""
    if not head:
        raise ValueError("head cannot be empty when building public index")

    head_pages = max(1, (len(head) + PAGE_SIZE - 1) // PAGE_SIZE)
    cursors = [0]
    for p in range(2, head_pages + 1):
        cursors.append(int(head[(p - 1) * PAGE_SIZE - 1]["id"]))
    cursors.extend(int(c) for c in tail_cursors)

    tail_shift = head_pages - BASE_HEAD_PAGES
    min_tail_page = head_pages + 1
    max_page = len(cursors)

    head_page_slices: list[tuple[int, list[dict[str, Any]]]] = []
    for p in range(1, head_pages + 1):
        start = (p - 1) * PAGE_SIZE
        end = start + PAGE_SIZE
        head_page_slices.append((p, head[start:end]))

    months, days = compute_page_anchors(head_page_slices)

    for ym, pg in sorted(tail_months.items(), key=lambda kv: kv[0], reverse=True):
        if ym not in months and ym != "unknown":
            adjusted = max(min_tail_page, min(max_page, int(pg) + tail_shift))
            months[ym] = adjusted

    for ymd, pg in sorted(tail_days.items(), key=lambda kv: kv[0], reverse=True):
        if ymd not in days and re.fullmatch(r"\d{4}-\d{2}-\d{2}", ymd):
            adjusted = max(min_tail_page, min(max_page, int(pg) + tail_shift))
            days[ymd] = adjusted

    ordered_months = dict(sorted(months.items(), key=lambda kv: kv[0], reverse=True))
    ordered_days = dict(sorted(days.items(), key=lambda kv: kv[0], reverse=True))

    return {
        "version": 3,
        "tz": tz_name,
        "updated_at": updated_at or utc_now_iso(),
        "source": source,
        "total_posts": max(len(head), int(total_posts)),
        "total_pages": len(cursors),
        "latest_id": int(head[0]["id"]),
        "cursors": cursors,
        "months": ordered_months,
        "days": ordered_days,
    }


def apply_head_sync(
    head: list[dict[str, Any]],
    tail_cursors: list[int],
    tail_months: dict[str, int],
    tail_days: dict[str, int],
    total_posts: int,
    fetched_items: list[dict[str, Any]],
    fetched_min_id: int | None,
    reconcile_deletions: bool = False,
) -> tuple[list[dict[str, Any]], list[int], dict[str, int], dict[str, int], int, int, int, int]:
    head = normalize_head(head)
    tail_cursors = [int(c) for c in tail_cursors]
    tail_months = {str(k): int(v) for k, v in tail_months.items()}
    tail_days = {str(k): int(v) for k, v in tail_days.items()}

    if not head:
        raise ValueError("增量状态缺少 head，无法增量同步。")

    fetched_map: dict[int, dict[str, Any]] = {}
    for item in fetched_items:
        pid = int(item["id"])
        ym = str(item.get("ym") or "unknown")
        ymd = str(item.get("ymd") or "")
        if ymd and ym == "unknown":
            ym = ymd[:7]
        entry: dict[str, Any] = {"id": pid, "ym": ym}
        if ymd:
            entry["ymd"] = ymd
        existing = fetched_map.get(pid)
        if existing is None or (ymd and not existing.get("ymd")):
            fetched_map[pid] = entry

    last_known_id = int(head[0]["id"])
    old_anchor_id = int(head[-1]["id"]) if tail_cursors else None
    existing_by_id = {int(item["id"]): item for item in head}

    added = 0
    deleted = 0
    enriched = 0

    new_entries: list[dict[str, Any]] = []
    for pid in sorted(fetched_map.keys(), reverse=True):
        fresh = fetched_map[pid]
        if pid > last_known_id:
            new_entries.append(fresh)
            added += 1
        elif pid in existing_by_id:
            old_item = existing_by_id[pid]
            if fresh.get("ymd") and old_item.get("ymd") != fresh.get("ymd"):
                old_item["ymd"] = fresh["ymd"]
                old_item["ym"] = fresh["ym"]
                enriched += 1
            elif fresh.get("ym") != "unknown" and old_item.get("ym") != fresh.get("ym"):
                old_item["ym"] = fresh["ym"]
                enriched += 1

    if reconcile_deletions and fetched_min_id is not None and fetched_map:
        fetched_max_id = max(fetched_map.keys())
        kept_head: list[dict[str, Any]] = []
        for item in head:
            pid = int(item["id"])
            in_range = fetched_min_id <= pid <= fetched_max_id
            if in_range and pid not in fetched_map:
                deleted += 1
                continue
            kept_head.append(item)
        if kept_head:
            head = kept_head
        if tail_cursors and old_anchor_id is not None and head[-1]["id"] != old_anchor_id:
            if tail_cursors[0] == old_anchor_id:
                tail_cursors[0] = int(head[-1]["id"])

    if new_entries:
        head = new_entries + head

    head = normalize_head(head)

    while len(head) >= HEAD_LIMIT + PAGE_SIZE:
        dropped = head[-PAGE_SIZE:]
        head = head[:-PAGE_SIZE]
        tail_cursors.insert(0, int(head[-1]["id"]))

        dropped_months, dropped_days = compute_page_anchors([(BASE_HEAD_PAGES + 1, dropped)])
        new_tail_months = dict(dropped_months)
        for ym, pg in tail_months.items():
            if ym not in new_tail_months:
                new_tail_months[ym] = pg + 1
        tail_months = new_tail_months

        new_tail_days = dict(dropped_days)
        for ymd, pg in tail_days.items():
            if ymd not in new_tail_days:
                new_tail_days[ymd] = pg + 1
        tail_days = new_tail_days

    total_posts = max(len(head), int(total_posts) + added - deleted)
    return head, tail_cursors, tail_months, tail_days, total_posts, added, deleted, enriched


def fetch_top_pages(
    channel: str,
    last_known_id: int,
    reconcile_until_id: int | None = None,
    max_pages: int = MAX_FETCH_PAGES,
    tz: tzinfo | None = None,
) -> tuple[list[dict[str, Any]], int | None, bool]:
    collected: list[dict[str, Any]] = []
    before: int | None = None
    target_id = reconcile_until_id if reconcile_until_id is not None else last_known_id
    reached_target = False
    overall_min_id: int | None = None

    for page_idx in range(max_pages):
        if page_idx > 0:
            time.sleep(REQUEST_INTERVAL_SECONDS)
        page_items = fetch_page_posts(channel, before, tz=tz)
        if not page_items:
            reached_target = True
            break

        page_min = min(item["id"] for item in page_items)
        overall_min_id = page_min if overall_min_id is None else min(overall_min_id, page_min)
        collected.extend(page_items)

        if page_min <= target_id:
            reached_target = True
            break
        if before is not None and page_min >= before:
            break
        before = page_min

    return collected, overall_min_id, reached_target


def backfill_tail_anchors(
    channel: str,
    tail_cursors: list[int],
    tz: tzinfo,
) -> tuple[dict[str, int], dict[str, int]]:
    """
    Freshly recompute BOTH tail_months and tail_days in local timezone using
    top-of-page anchoring (so jumping to a date opens on that date, not the next day).
    """
    total = len(tail_cursors)
    if total == 0:
        return {}, {}

    print(f"开始全量重建历史年月/按日锚点（共 {total} 个尾段页，并发 {BACKFILL_WORKERS}）...", flush=True)
    found: list[tuple[int, list[dict[str, Any]]]] = []

    def worker(idx: int, cursor_id: int) -> tuple[int, list[dict[str, Any]]]:
        last_err: Exception | None = None
        for attempt in range(BACKFILL_RETRIES + 1):
            try:
                items = fetch_page_posts(channel, before=cursor_id, tz=tz)
                return BASE_HEAD_PAGES + 1 + idx, items
            except Exception as err:
                last_err = err
                if attempt < BACKFILL_RETRIES:
                    time.sleep(0.5 * (attempt + 1))
        raise RuntimeError(f"回填第 {idx + 1} 个尾段页 (before={cursor_id}) 失败: {last_err}")

    with ThreadPoolExecutor(max_workers=BACKFILL_WORKERS) as pool:
        futures = {pool.submit(worker, idx, cid): idx for idx, cid in enumerate(tail_cursors)}
        done_count = 0
        for fut in as_completed(futures):
            done_count += 1
            rel_page, items = fut.result()
            found.append((rel_page, items))
            if done_count % 200 == 0 or done_count == total:
                print(f"  进度: {done_count}/{total}", flush=True)

    tail_months, tail_days = compute_page_anchors(found)
    print(f"历史锚点重建完成：共 {len(tail_months)} 月 / {len(tail_days)} 日。", flush=True)
    return tail_months, tail_days


def comparable_public(payload: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in payload.items() if k not in ("updated_at", "source")}


def load_local_seed() -> tuple[dict[str, Any], dict[str, Any] | None]:
    data = json.loads(INDEX_PATH.read_text(encoding="utf-8")) if INDEX_PATH.exists() else {}
    file_state = json.loads(STATE_PATH.read_text(encoding="utf-8")) if STATE_PATH.exists() else None
    inline_state = data.get("state") if isinstance(data.get("state"), dict) else None
    if state_head_id(inline_state) > state_head_id(file_state):
        return data, inline_state
    return data, file_state


def load_active_index_and_state(
    kv: CloudflareKvClient | None,
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any] | None, dict[str, Any] | None, str]:
    local_data, local_state = load_local_seed()
    kv_public = kv.get_json(KV_PUBLIC_KEY) if kv else None
    kv_state = kv.get_json(KV_STATE_KEY) if kv else None

    kv_id = state_head_id(kv_state)
    local_id = state_head_id(local_state)

    if kv_id < 0 and local_id < 0:
        print(
            f"Error: Cloudflare KV 与本地 {STATE_PATH} 均无有效 state，无法增量同步。",
            file=sys.stderr,
        )
        sys.exit(1)

    if kv_id >= local_id and kv_state is not None:
        return (kv_public or local_data), kv_state, kv_public, kv_state, "kv"
    return local_data, local_state, kv_public, kv_state, "seed"


def should_reconcile_head(explicit_flag: bool) -> bool:
    if explicit_flag:
        return True
    env_flag = (os.environ.get("RECONCILE_HEAD") or "").strip().lower()
    if env_flag in ("1", "true", "yes"):
        return True
    minute = datetime.now(timezone.utc).minute
    return minute in (2, 3, 4, 32, 33, 34)


def write_local_files(public_index: dict[str, Any], state_payload: dict[str, Any]) -> None:
    INDEX_PATH.parent.mkdir(parents=True, exist_ok=True)
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    STATE_PATH.write_text(
        json.dumps(state_payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    INDEX_PATH.write_text(
        json.dumps(public_index, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Incremental Telegram BroadcastChannel page index sync")
    parser.add_argument(
        "--mode",
        choices=("auto", "kv", "file"),
        default="auto",
        help="Output target: Cloudflare KV, local files, or auto-detect from env.",
    )
    parser.add_argument(
        "--reconcile-head",
        action="store_true",
        help="Rescan full head window to drop deleted posts and refresh local dates.",
    )
    parser.add_argument(
        "--backfill-days",
        action="store_true",
        help="Recompute all historical YYYY-MM and YYYY-MM-DD anchors in local timezone.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Fetch and compute index without writing to KV or local files.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    channel = get_channel()
    tz_name, tz = get_index_timezone()

    cf_token = (os.environ.get("CLOUDFLARE_API_TOKEN") or "").strip()
    cf_account = (os.environ.get("CLOUDFLARE_ACCOUNT_ID") or "").strip()
    cf_ns = detect_kv_namespace_id()
    has_kv_env = bool(cf_token and cf_account and cf_ns)

    use_kv = args.mode == "kv" or (args.mode == "auto" and has_kv_env)
    if args.mode == "kv" and not has_kv_env:
        print(
            "Error: 缺少 Cloudflare KV 环境变量，请配置 CLOUDFLARE_API_TOKEN、CLOUDFLARE_ACCOUNT_ID（及可选 CLOUDFLARE_KV_NAMESPACE_ID）。",
            file=sys.stderr,
        )
        sys.exit(1)

    kv = CloudflareKvClient(cf_account, cf_ns, cf_token) if use_kv else None

    data, state, kv_public, kv_state, origin = load_active_index_and_state(kv)
    head = normalize_head(list(state.get("head") or []))
    tail_cursors = [int(c) for c in (state.get("tail_cursors") or [])]
    tail_months = {str(k): int(v) for k, v in (state.get("tail_months") or {}).items()}
    tail_days = {str(k): int(v) for k, v in (state.get("tail_days") or {}).items()}

    if not head:
        print("Error: 增量状态缺少 head，无法增量同步。", file=sys.stderr)
        sys.exit(1)

    last_known_id = int(head[0]["id"])
    state_tz = str(state.get("tz") or "")
    do_reconcile = should_reconcile_head(args.reconcile_head)
    missing_ymd_count = sum(1 for item in head if not item.get("ymd"))
    if missing_ymd_count > 0 or state_tz != tz_name:
        # Re-enrich head dates when upgrading from legacy/UTC state to local timezone.
        do_reconcile = True

    reconcile_until_id = int(head[-1]["id"]) if do_reconcile else None
    fetched_items, fetched_min_id, _ = fetch_top_pages(
        channel=channel,
        last_known_id=last_known_id,
        reconcile_until_id=reconcile_until_id,
        max_pages=MAX_FETCH_PAGES,
        tz=tz,
    )
    if not fetched_items:
        print("Warning: Telegram 返回为空，跳过本次更新以保护索引。", file=sys.stderr)
        return

    base_total = int(data.get("total_posts", len(head)))
    head, tail_cursors, tail_months, tail_days, total_posts, added, deleted, enriched = apply_head_sync(
        head=head,
        tail_cursors=tail_cursors,
        tail_months=tail_months,
        tail_days=tail_days,
        total_posts=base_total,
        fetched_items=fetched_items,
        fetched_min_id=fetched_min_id,
        reconcile_deletions=do_reconcile,
    )

    backfill_flag = args.backfill_days or (os.environ.get("BACKFILL_DAYS") or "").strip().lower() in (
        "1",
        "true",
        "yes",
    )
    backfilled = False
    if backfill_flag:
        tail_months, tail_days = backfill_tail_anchors(channel, tail_cursors, tz)
        backfilled = True
        # Re-fetch the newest page after a multi-minute backfill so latest_id & page 2 stay fresh.
        try:
            fresh_top = fetch_page_posts(channel, before=None, tz=tz)
            if fresh_top:
                fresh_min = min(item["id"] for item in fresh_top)
                head, tail_cursors, tail_months, tail_days, total_posts, extra_added, extra_del, extra_enr = apply_head_sync(
                    head=head,
                    tail_cursors=tail_cursors,
                    tail_months=tail_months,
                    tail_days=tail_days,
                    total_posts=total_posts,
                    fetched_items=fresh_top,
                    fetched_min_id=fresh_min,
                    reconcile_deletions=False,
                )
                added += extra_added
                deleted += extra_del
                enriched += extra_enr
        except Exception as err:
            print(f"Warning: 回填后刷新最新页失败（将在下一次 5 分钟任务补齐）: {err}", file=sys.stderr, flush=True)

    source_label = "kv" if use_kv else "static"
    public_index = build_public_index(
        head=head,
        tail_cursors=tail_cursors,
        tail_months=tail_months,
        tail_days=tail_days,
        total_posts=total_posts,
        source=source_label,
        tz_name=tz_name,
    )
    state_payload = {
        "tz": tz_name,
        "head": head,
        "tail_cursors": tail_cursors,
        "tail_months": tail_months,
        "tail_days": tail_days,
    }

    changed_public = (kv_public is None) if use_kv else True
    if use_kv and kv_public is not None:
        changed_public = comparable_public(public_index) != comparable_public(kv_public)

    changed_state = (kv_state is None) if use_kv else True
    if use_kv and kv_state is not None:
        changed_state = state_payload != kv_state

    summary = (
        f"频道 @{channel}（来源: {origin}，tz: {tz_name}，mode: {'kv' if use_kv else 'file'}，"
        f"reconcile={do_reconcile}）：新增 {added}，删除 {deleted}，补全/修正日期 {enriched}，"
        f"当前 {total_posts} 条 / {public_index['total_pages']} 页 / "
        f"{len(public_index['months'])} 月 / {len(public_index['days'])} 日。"
    )

    if args.dry_run:
        print(f"[DRY-RUN] {summary} (public_changed={changed_public}, state_changed={changed_state})", flush=True)
        return

    if use_kv and kv is not None:
        if not changed_public and not changed_state and not backfilled:
            print(f"无变更，跳过写入 KV。{summary}", flush=True)
            return
        if changed_public or backfilled:
            kv.put_json(KV_PUBLIC_KEY, public_index)
        if changed_state or backfilled:
            kv.put_json(KV_STATE_KEY, state_payload)
        print(f"KV 写入完成。{summary}", flush=True)
    else:
        write_local_files(public_index, state_payload)
        print(f"本地文件写入完成。{summary}", flush=True)


if __name__ == "__main__":
    main()
