"""Hooks de Behave para gestionar el ciclo de vida del navegador Selenium."""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Any

from selenium import webdriver
from selenium.webdriver.chrome.options import Options


def _is_headless() -> bool:
    """Indica si Chrome debe abrirse en modo headless (default: True)."""
    return os.getenv("E2E_HEADLESS", "true").strip().lower() not in {"0", "false", "no"}


def before_all(context: Any) -> None:
    """Configura la URL base de la aplicacion web."""
    context.base_url = os.getenv("E2E_BASE_URL", "http://localhost:4200").rstrip("/")
    context.screenshots_dir = Path("screenshots")


def before_scenario(context: Any, _scenario: Any) -> None:
    """Inicia una instancia limpia de Chrome antes de cada escenario."""
    options = Options()
    if _is_headless():
        options.add_argument("--headless=new")
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--window-size=1440,900")

    context.driver = webdriver.Chrome(options=options)
    context.driver.implicitly_wait(2)


def after_scenario(context: Any, scenario: Any) -> None:
    """Toma captura de pantalla si falla el escenario y cierra el navegador."""
    driver = getattr(context, "driver", None)
    if driver is None:
        return

    try:
        if getattr(scenario, "status", None) == "failed":
            context.screenshots_dir.mkdir(parents=True, exist_ok=True)
            safe_name = re.sub(r"[^a-zA-Z0-9_-]+", "_", scenario.name).strip("_")
            driver.save_screenshot(str(context.screenshots_dir / f"{safe_name}.png"))
    finally:
        driver.quit()
