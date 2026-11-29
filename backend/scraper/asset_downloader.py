#!/usr/bin/env python3
"""
High-Resolution Asset & Screenshot Downloader for Benchmarking
Downloads promotional screenshots from scraped Google Play games.
"""

import os
import json
import urllib.request

DATA_DIR = os.path.join(os.path.dirname(__file__), 'data')
RAW_DATA_PATH = os.path.join(DATA_DIR, 'market_raw_data.json')
ASSETS_DIR = os.path.join(os.path.dirname(__file__), 'downloaded_assets')
os.makedirs(ASSETS_DIR, exist_ok=True)

def download_assets(max_per_app=3):
    if not os.path.exists(RAW_DATA_PATH):
        print(f"[!] File not found: {RAW_DATA_PATH}")
        return

    with open(RAW_DATA_PATH, 'r', encoding='utf-8') as f:
        data = json.load(f)

    print(f"\n📥 Downloading High-Res Screenshots for {len(data)} Games...")

    for app_id, app_info in data.items():
        title_slug = "".join([c if c.isalnum() else "_" for c in app_info.get('title', app_id)[:24]])
        app_folder = os.path.join(ASSETS_DIR, f"{title_slug}_{app_id[:12]}")
        os.makedirs(app_folder, exist_ok=True)

        screenshots = app_info.get('screenshots', [])[:max_per_app]
        print(f"   -> {app_info.get('title', app_id)}: downloading {len(screenshots)} screenshots...")

        for idx, shot_url in enumerate(screenshots, 1):
            file_name = f"shot_{idx:02d}.jpg"
            save_path = os.path.join(app_folder, file_name)
            if not os.path.exists(save_path):
                try:
                    # Google Play screenshot URLs usually have =w... sizing params; we can fetch original high-res!
                    req = urllib.request.Request(shot_url, headers={'User-Agent': 'Mozilla/5.0'})
                    with urllib.request.urlopen(req, timeout=10) as resp, open(save_path, 'wb') as out_f:
                        out_f.write(resp.read())
                except Exception as e:
                    print(f"      [!] Failed to download {shot_url}: {e}")

    print("\n✓ All screenshot downloads finished!")

if __name__ == '__main__':
    download_assets()

