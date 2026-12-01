"""Clase base del patron Page Object Model (POM) para Selenium."""

from __future__ import annotations

from typing import Tuple

from selenium.webdriver.remote.webdriver import WebDriver
from selenium.webdriver.remote.webelement import WebElement
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

Locator = Tuple[str, str]


class BasePage:
    """Encapsula esperas explicitas y acciones comunes de Selenium."""

    def __init__(self, driver: WebDriver, base_url: str, timeout: int = 10) -> None:
        self.driver = driver
        self.base_url = base_url.rstrip("/")
        self.wait = WebDriverWait(driver, timeout)

    def open_path(self, path: str) -> None:
        """Navega a una ruta relativa de la aplicacion."""
        normalized = path if path.startswith("/") else f"/{path}"
        self.driver.get(f"{self.base_url}{normalized}")

    def wait_visible(self, locator: Locator) -> WebElement:
        """Espera hasta que un elemento sea visible y lo devuelve."""
        return self.wait.until(EC.visibility_of_element_located(locator))

    def wait_clickable(self, locator: Locator) -> WebElement:
        """Espera hasta que un elemento sea clickeable y lo devuelve."""
        return self.wait.until(EC.element_to_be_clickable(locator))

    def click(self, locator: Locator) -> None:
        """Hace clic en un elemento cuando esta disponible."""
        self.wait_clickable(locator).click()

    def type_text(self, locator: Locator, value: str) -> None:
        """Limpia un campo visible y escribe el texto indicado."""
        element = self.wait_visible(locator)
        element.clear()
        element.send_keys(value)

    def wait_url_contains(self, fragment: str) -> bool:
        """Espera a que la URL actual contenga un fragmento esperado."""
        return bool(self.wait.until(EC.url_contains(fragment)))
