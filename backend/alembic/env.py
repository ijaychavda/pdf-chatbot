from __future__ import annotations

import sys
from logging.config import fileConfig
from pathlib import Path

from alembic import context
from sqlalchemy import engine_from_config, pool

# Make the backend package importable when Alembic runs from the CLI.
API_DIR = Path(__file__).resolve().parents[1]
if str(API_DIR) not in sys.path:
    sys.path.insert(0, str(API_DIR))

from app import models  # noqa: E402,F401  (register every model on Base.metadata)
from app.core.config import get_settings  # noqa: E402
from app.core.db import Base  # noqa: E402

config = context.config
target_metadata = Base.metadata

# Programmatic migrations (app startup, tests) inherit the app's logging setup.
if config.config_file_name is not None and "database_url" not in config.attributes:
    fileConfig(config.config_file_name, disable_existing_loggers=False)


def get_url() -> str:
    """Prefer an explicit URL (programmatic/test), then env, then app settings."""
    explicit = config.attributes.get("database_url")
    if explicit:
        return str(explicit)
    ini_url = config.get_main_option("sqlalchemy.url")
    if ini_url:
        return ini_url
    x_args = context.get_x_argument(as_dictionary=True)
    if x_args.get("url"):
        return x_args["url"]
    return get_settings().database_url


def run_migrations_offline() -> None:
    url = get_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        compare_type=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    section = config.get_section(config.config_ini_section) or {}
    url = get_url()
    if url.startswith("sqlite"):
        # Ensure the parent directory exists before SQLite opens the file.
        raw = url.split("sqlite:///", 1)[-1].split("?", 1)[0]
        if raw and raw != ":memory:":
            Path(raw).expanduser().resolve().parent.mkdir(parents=True, exist_ok=True)
    connectable = engine_from_config(
        {**section, "sqlalchemy.url": url},
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        future=True,
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
