"""Đường dẫn chuẩn của dự án — dùng chung cho app, CLI và thư viện."""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

CONFIG_DIR = ROOT / "config"
DATA_DIR = ROOT / "data"
STATE_DIR = ROOT / "state"
SCRIPTS_DIR = ROOT / "scripts"

FARMING_PATH = DATA_DIR / "interaction_farming.json"
ACTIONS_SCHEMA_PATH = DATA_DIR / "actions_schema.json"

UI_STATE_PATH = STATE_DIR / "ui_config.json"
HISTORY_PATH = STATE_DIR / "history.json"
LATEST_PLAN_PATH = STATE_DIR / "latest_plan.json"
COMMENT_USAGE_PATH = STATE_DIR / "comment_usage.json"
USED_COMMENTS_PATH = STATE_DIR / "used_comments.json"

