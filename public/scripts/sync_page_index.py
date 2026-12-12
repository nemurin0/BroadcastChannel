import json
import os
import re
import time
import urllib.request
from pathlib import Path

CHANNEL = os.environ.get("TG_CHANNEL", "isyohakudatsu")
PAGE_SIZE = 20
HEAD_LIMIT = 200
INDEX_PATH = Path("public/page-index.json")

POST_RE = re.compile(
    r'data-post="[^/]+/(\d+)".*?<time datetime="(\d{4}-\d{2})',
    re.S,
)


def fetch_new_posts(stop_id: int):
    new_items = []
    seen = set()
    before = None

    while True:
        url = f"https://t.me/s/{CHANNEL}" + (f"?before={before}" if before else "")
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        html = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", "ignore")

        matches = POST_RE.findall(html)
        if not matches:
            break

        page_posts = []
        reached_old = False
        for pid_str, ym in matches:
            pid = int(pid_str)
            if pid <= stop_id:
                reached_old = True
                continue
            if pid not in seen:
                seen.add(pid)
                page_posts.append({"id": pid, "ym": ym})

        # 页面内从上到下是旧到新，反转为新到旧
        page_posts.reverse()
        new_items.extend(page_posts)

        if reached_old:
            break

        oldest = min(int(m[0]) for m in matches)
        if before is not None and oldest >= before:
            break
        before = oldest
        time.sleep(0.8)

    new_items.sort(key=lambda x: x["id"], reverse=True)
    return new_items


def main():
    if not INDEX_PATH.exists():
        raise FileNotFoundError("未找到 public/page-index.json，请先上传冷启动生成的索引文件。")

    data = json.loads(INDEX_PATH.read_text(encoding="utf-8"))
    state = data["state"]
    head = state["head"]
    tail_cursors = state["tail_cursors"]
    tail_months = state["tail_months"]

    last_known_id = head[0]["id"] if head else 0
    new_items = fetch_new_posts(last_known_id)
    if not new_items:
        print("暂无新消息，索引无需更新。")
        return

    combined = new_items + head
    shifted_pages = 0

    # 每累计满 20 条旧动态，向 tail_cursors 压入一个新分页点，保持历史页码零漂移
    while len(combined) >= HEAD_LIMIT + PAGE_SIZE:
        chunk = combined[-PAGE_SIZE:]
        combined = combined[:-PAGE_SIZE]
        boundary_id = combined[-1]["id"]
        tail_cursors.insert(0, boundary_id)
        shifted_pages += 1
        for item in chunk:
            if item["ym"] not in tail_months:
                tail_months[item["ym"]] = HEAD_LIMIT // PAGE_SIZE + 1

    if shifted_pages > 0:
        for ym in list(tail_months.keys()):
            tail_months[ym] += shifted_pages

    head_pages = max(1, (len(combined) + PAGE_SIZE - 1) // PAGE_SIZE)
    head_cursors = [0]
    for p in range(2, head_pages + 1):
        head_cursors.append(combined[(p - 1) * PAGE_SIZE - 1]["id"])

    merged_months = {}
    for idx, item in enumerate(combined):
        if item["ym"] not in merged_months:
            merged_months[item["ym"]] = idx // PAGE_SIZE + 1
    for ym, pg in tail_months.items():
        if ym not in merged_months:
            merged_months[ym] = pg

    data["total_posts"] += len(new_items)
    data["cursors"] = head_cursors + tail_cursors
    data["total_pages"] = len(data["cursors"])
    data["months"] = merged_months
    data["state"] = {
        "head": combined,
        "tail_cursors": tail_cursors,
        "tail_months": tail_months,
    }

    INDEX_PATH.write_text(
        json.dumps(data, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"增量同步完成：新增 {len(new_items)} 条，当前共 {data['total_pages']} 页。")


if __name__ == "__main__":
    main()
