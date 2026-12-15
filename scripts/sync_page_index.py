from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.request
from pathlib import Path

PAGE_SIZE = 20
HEAD_LIMIT = 200
INDEX_PATH = Path("public/page-index.json")
STATE_PATH = Path("data/page-index-state.json")
WORKFLOW_PATH = Path(".github/workflows/update-page-index.yml")
MAX_FETCH_PAGES = 30
REQUEST_INTERVAL_SECONDS = 0.3

POST_ID_RE = re.compile(r'data-post="[^/"]+/(\d+)"')
TIME_YM_RE = re.compile(r'<time[^>]+datetime="(\d{4}-\d{2})')


def get_channel() -> str:
    raw = (os.environ.get("CHANNEL") or os.environ.get("TELEGRAM_CHANNEL") or "").strip()
    raw = re.sub(r"^https?://(?:t\.me|telegram\.me|telegram\.dog)/(?:s/)?", "", raw)
    raw = raw.lstrip("@").split("/")[0].split("?")[0].strip()
    if not raw or raw == "你的频道英文名":
        print("Error: 未配置有效的频道英文名，请检查 workflow 中的 CHANNEL 变量。", file=sys.stderr)
        sys.exit(1)
    return raw


def fetch_page_posts(channel: str, before: int | None = None) -> list[dict]:
    last_err = None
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
            with urllib.request.urlopen(req, timeout=20) as resp:
                html = resp.read().decode("utf-8", errors="ignore")
            chunks = html.split('<div class="tgme_widget_message_wrap')
            items = []
            for chunk in chunks[1:]:
                m_id = POST_ID_RE.search(chunk)
                if not m_id:
                    continue
                m_dt = TIME_YM_RE.search(chunk)
                items.append({
                    "id": int(m_id.group(1)),
                    "ym": m_dt.group(1) if m_dt else "unknown",
                })
            return items
        except Exception as err:
            last_err = err
    raise RuntimeError(f"抓取频道页面失败: {last_err}")


def state_head_id(state: dict | None) -> int:
    if not isinstance(state, dict):
        return -1
    head = state.get("head")
    if isinstance(head, list) and head and isinstance(head[0], dict) and "id" in head[0]:
        return int(head[0]["id"])
    return -1


def can_persist_split_state() -> bool:
    if os.environ.get("GITHUB_ACTIONS") != "true":
        return True
    if not WORKFLOW_PATH.exists():
        return True
    workflow_text = WORKFLOW_PATH.read_text(encoding="utf-8", errors="ignore")
    return "data/page-index-state.json" in workflow_text


def load_index_and_state() -> tuple[dict, dict, bool]:
    data = json.loads(INDEX_PATH.read_text(encoding="utf-8")) if INDEX_PATH.exists() else {}
    file_state = json.loads(STATE_PATH.read_text(encoding="utf-8")) if STATE_PATH.exists() else None
    inline_state = data.get("state") if isinstance(data.get("state"), dict) else None

    file_id = state_head_id(file_state)
    inline_id = state_head_id(inline_state)

    if file_id < 0 and inline_id < 0:
        print(
            f"Error: 找不到 {STATE_PATH}，且 {INDEX_PATH} 中不包含有效 state，无法增量同步。",
            file=sys.stderr,
        )
        sys.exit(1)

    if inline_id > file_id:
        return data, inline_state, True

    return data, file_state, bool(inline_state is not None)


def write_outputs(public_index: dict, state_payload: dict, split_mode: bool) -> None:
    INDEX_PATH.parent.mkdir(parents=True, exist_ok=True)
    if split_mode:
        STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
        STATE_PATH.write_text(
            json.dumps(state_payload, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        INDEX_PATH.write_text(
            json.dumps(public_index, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
    else:
        combined = {**public_index, "state": state_payload}
        INDEX_PATH.write_text(
            json.dumps(combined, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )


def main() -> None:
    channel = get_channel()
    data, state, has_inline_state = load_index_and_state()
    split_mode = can_persist_split_state()

    if not split_mode:
        print(
            "Warning: .github/workflows/update-page-index.yml 尚未将 data/page-index-state.json 加入 git add，"
            "本次暂回退为单文件写入以避免状态丢失。",
            file=sys.stderr,
        )

    head: list[dict] = list(state.get("head") or [])
    tail_cursors: list[int] = list(state.get("tail_cursors") or [])
    tail_months: dict[str, int] = dict(state.get("tail_months") or {})

    if not head:
        print("Error: 增量状态缺少 head，无法增量同步。", file=sys.stderr)
        sys.exit(1)

    last_known_id = int(head[0]["id"])
    collected: dict[int, str] = {}
    before: int | None = None

    for page_idx in range(MAX_FETCH_PAGES):
        if page_idx > 0:
            time.sleep(REQUEST_INTERVAL_SECONDS)
        page_items = fetch_page_posts(channel, before)
        if not page_items:
            break

        min_id = min(item["id"] for item in page_items)
        for item in page_items:
            if item["id"] > last_known_id:
                collected[item["id"]] = item["ym"]

        if min_id <= last_known_id:
            break
        if before is not None and min_id >= before:
            break
        before = min_id

    existing_ids = {int(item["id"]) for item in head}
    new_posts = [
        {"id": mid, "ym": collected[mid]}
        for mid in sorted(collected.keys(), reverse=True)
        if mid not in existing_ids
    ]

    if not new_posts:
        if split_mode and (has_inline_state or not STATE_PATH.exists()):
            cursors = list(data.get("cursors") or [])
            months = dict(data.get("months") or {})
            total_posts = int(data.get("total_posts", len(head)))
            write_outputs(
                {
                    "total_posts": total_posts,
                    "total_pages": len(cursors),
                    "latest_id": last_known_id,
                    "cursors": cursors,
                    "months": months,
                },
                {
                    "head": head,
                    "tail_cursors": tail_cursors,
                    "tail_months": tail_months,
                },
                split_mode=True,
            )
            print(f"已完成索引状态拆分迁移（最新已索引 ID: {last_known_id}）。")
        else:
            print(f"频道 @{channel} 暂无新动态（最新已索引 ID: {last_known_id}）。")
        return

    head = new_posts + head
    base_head_pages = HEAD_LIMIT // PAGE_SIZE

    while len(head) >= HEAD_LIMIT + PAGE_SIZE:
        dropped = head[-PAGE_SIZE:]
        head = head[:-PAGE_SIZE]
        tail_cursors.insert(0, int(head[-1]["id"]))
        new_tail_months: dict[str, int] = {}
        for item in dropped:
            ym = item["ym"]
            if ym not in new_tail_months:
                new_tail_months[ym] = base_head_pages + 1
        for ym, pg in tail_months.items():
            if ym not in new_tail_months:
                new_tail_months[ym] = pg + 1
        tail_months = new_tail_months

    if tail_cursors:
        head_pages = base_head_pages
        cursors = [0]
        for p in range(2, head_pages + 1):
            cursors.append(int(head[(p - 1) * PAGE_SIZE - 1]["id"]))
        cursors.extend(tail_cursors)
    else:
        head_pages = max(1, (len(head) + PAGE_SIZE - 1) // PAGE_SIZE)
        cursors = [0]
        for p in range(2, head_pages + 1):
            cursors.append(int(head[(p - 1) * PAGE_SIZE - 1]["id"]))

    months: dict[str, int] = {}
    for idx, item in enumerate(head):
        ym = item["ym"]
        if ym not in months:
            months[ym] = min(head_pages, idx // PAGE_SIZE + 1)
    for ym, pg in tail_months.items():
        if ym not in months:
            months[ym] = pg

    total_posts = int(data.get("total_posts", len(head))) + len(new_posts)
    public_index = {
        "total_posts": total_posts,
        "total_pages": len(cursors),
        "latest_id": int(head[0]["id"]),
        "cursors": cursors,
        "months": months,
    }
    state_payload = {
        "head": head,
        "tail_cursors": tail_cursors,
        "tail_months": tail_months,
    }

    write_outputs(public_index, state_payload, split_mode=split_mode)
    print(f"增量同步完成：新增 {len(new_posts)} 条动态，当前共 {total_posts} 条 / {len(cursors)} 页。")


if __name__ == "__main__":
    main()
