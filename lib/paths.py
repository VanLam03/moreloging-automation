"""Đường dẫn chuẩn của dự án — dùng chung cho app, CLI và thư viện."""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

CONFIG_DIR = ROOT / "config"
DATA_DIR = ROOT / "data"
STATE_DIR = ROOT / "state"
SCRIPTS_DIR = ROOT / "scripts"

TASK_POOL_PATH = CONFIG_DIR / "task_pool.json"
PERSONAS_PATH = CONFIG_DIR / "personas.json"

KEYWORDS_PATH = DATA_DIR / "keywords.txt"
VIDEO_LINKS_PATH = DATA_DIR / "video_links.txt"
VIDEO_COMMENTS_PATH = DATA_DIR / "video_comments.txt"
TIKTOK_LINKS_PATH = DATA_DIR / "tiktok_links.txt"
CHANNELS_PATH = DATA_DIR / "channels.txt"
FARMING_PATH = DATA_DIR / "interaction_farming.json"

UI_STATE_PATH = STATE_DIR / "ui_config.json"
HISTORY_PATH = STATE_DIR / "history.json"
LATEST_PLAN_PATH = STATE_DIR / "latest_plan.json"
COMMENT_USAGE_PATH = STATE_DIR / "comment_usage.json"
