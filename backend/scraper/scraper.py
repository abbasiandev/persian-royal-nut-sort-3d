#!/usr/bin/env python3
"""
Google Play Deep Market Scraper for Nut Sort & Screw Puzzle Games
Extracts app metadata, search rankings, high-res visual assets, and user sentiment.
"""

import os
import json
import time
from google_play_scraper import app, reviews, search, Sort

DATA_DIR = os.path.join(os.path.dirname(__file__), 'data')
os.makedirs(DATA_DIR, exist_ok=True)

TARGET_APPS = [
    "nut.sort.color.puzzle.offline.games",   # Primary User-Linked Sample
    "com.abigames.wood.nuts.bolts.puzzle",   # Top 50M+ Hits
    "com.rollic.screwjam",                  # Top Grossing Zynga/Rollic
    "com.gma.water.sort.puzzle",            # Color Sort Pioneer
    "com.ball.sort.puzzle",                 # Classic Ball Sort
]

SEARCH_QUERIES = [
    "nut sort color puzzle",
    "screw puzzle 3d",
    "bolt nut color sort"
]

def scrape_market():
    print("=" * 70)
    print("🚀 STARTING DEEP GOOGLE PLAY SCRAPING PIPELINE")
    print("=" * 70)

    all_apps_data = {}
    discovered_ids = set(TARGET_APPS)

    # 1. Search Google Play for Trending Games in the Niche
    print("\n🔍 Phase 1: Querying Google Play Search for Trending Games...")
    for q in SEARCH_QUERIES:
        print(f"   -> Searching: '{q}'")
        try:
            results = search(q, lang='en', country='us', n_hits=8)
            for item in results:
                app_id = item.get('appId')
                if app_id:
                    discovered_ids.add(app_id)
        except Exception as e:
            print(f"      [!] Search error for '{q}': {e}")
        time.sleep(1)

    print(f"\n📦 Total Unique Target Games Identified: {len(discovered_ids)}")

    # 2. Scrape Detailed Metadata & Reviews for each target
    print("\n📥 Phase 2: Extracting App Details, High-Res Assets & Reviews...")
    for idx, app_id in enumerate(discovered_ids, 1):
        print(f"\n[{idx}/{len(discovered_ids)}] Processing: {app_id}")
        try:
            details = app(app_id, lang='en', country='us')
            print(f"    Title: {details.get('title')}")
            print(f"    Installs: {details.get('installs')}")
            print(f"    Score: {details.get('score')} ⭐ ({details.get('ratings')} ratings)")

            # Fetch Negative Reviews (1-2 stars) to extract complaints/gaps
            print("    -> Mining Negative Reviews (1-2 Stars)...")
            neg_reviews, _ = reviews(
                app_id,
                lang='en',
                country='us',
                sort=Sort.MOST_RELEVANT,
                filter_score_with=1,
                count=60
            )

            # Fetch Positive Reviews (5 stars) to extract trends/delight
            print("    -> Mining Positive Reviews (5 Stars)...")
            pos_reviews, _ = reviews(
                app_id,
                lang='en',
                country='us',
                sort=Sort.MOST_RELEVANT,
                filter_score_with=5,
                count=60
            )

            all_apps_data[app_id] = {
                "appId": app_id,
                "title": details.get('title'),
                "developer": details.get('developer'),
                "installs": details.get('installs'),
                "minInstalls": details.get('minInstalls'),
                "score": details.get('score'),
                "ratings": details.get('ratings'),
                "reviewsCount": details.get('reviews'),
                "genre": details.get('genre'),
                "icon": details.get('icon'),
                "headerImage": details.get('headerImage'),
                "screenshots": details.get('screenshots', []),
                "description": details.get('description'),
                "summary": details.get('summary'),
                "recentChanges": details.get('recentChanges'),
                "updated": details.get('updated'),
                "version": details.get('version'),
                "negativeReviews": [
                    {
                        "score": r.get('score'),
                        "content": r.get('content'),
                        "thumbsUp": r.get('thumbsUpCount'),
                        "at": str(r.get('at'))
                    }
                    for r in neg_reviews
                ],
                "positiveReviews": [
                    {
                        "score": r.get('score'),
                        "content": r.get('content'),
                        "thumbsUp": r.get('thumbsUpCount'),
                        "at": str(r.get('at'))
                    }
                    for r in pos_reviews
                ]
            }

            print(f"    ✓ Scraped {len(neg_reviews)} neg reviews, {len(pos_reviews)} pos reviews, {len(details.get('screenshots', []))} screenshots.")
        except Exception as e:
            print(f"    [X] Failed scraping {app_id}: {e}")

        time.sleep(1.2) # Rate limit courtesy

    # 3. Save Raw Data
    output_path = os.path.join(DATA_DIR, 'market_raw_data.json')
    with open(output_path, 'w', encoding='utf-8') as f:
        json.dump(all_apps_data, f, ensure_ascii=False, indent=2)

    print("\n" + "=" * 70)
    print(f"💾 DATA EXTRACTION COMPLETE! Saved to: {output_path}")
    print("=" * 70)
    return all_apps_data

if __name__ == '__main__':
    scrape_market()

