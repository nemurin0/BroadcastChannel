import json
import os
import re
import sys
import urllib.request
from pathlib import Path

PAGE_SIZE = 20
HEAD_LIMIT = 200
INDEX_PATH = Path("public/page-index.json")
MAX_FETCH_PAGES = 30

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


def main() -> None:
    channel = get_channel()
    if not INDEX_PATH.exists():
        print(f"Error: 找不到 {INDEX_PATH}，请确认 page-index.json 已在 public/ 目录。", file=sys.stderr)
        sys.exit(1)

    data = json.loads(INDEX_PATH.read_text(encoding="utf-8"))
    state = data.get("state") or {}
    head: list[dict] = list(state.get("head") or [])
    tail_cursors: list[int] = list(state.get("tail_cursors") or [])
    tail_months: dict[str, int] = dict(state.get("tail_months") or {})

    if not head:
        print("Error: page-index.json 缺少 state.head，无法增量同步。", file=sys.stderr)
        sys.exit(1)

    last_known_id = int(head[0]["id"])
    collected: dict[int, str] = {}
    before: int | None = None

    for _ in range(MAX_FETCH_PAGES):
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

    if not collected:
        print(f"频道 @{channel} 暂无新动态（最新已索引 ID: {last_known_id}）。")
        return

    existing_ids = {int(item["id"]) for item in head}
    new_posts = [
        {"id": mid, "ym": collected[mid]}
        for mid in sorted(collected.keys(), reverse=True)
        if mid not in existing_ids
    ]
    if not new_posts:
        print("无新增去重动态。")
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
    updated = {
        "total_posts": total_posts,
        "total_pages": len(cursors),
        "cursors": cursors,
        "months": months,
        "state": {
            "head": head,
            "tail_cursors": tail_cursors,
            "tail_months": tail_months,
        },
    }

    INDEX_PATH.write_text(
        json.dumps(updated, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"增量同步完成：新增 {len(new_posts)} 条动态，当前共 {total_posts} 条 / {len(cursors)} 页。")


if __name__ == "__main__":
    main()
