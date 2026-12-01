"""Step definitions base (smoke) para verificar carga inicial y guard de autenticacion."""

from __future__ import annotations

from typing import Any

from behave import given, then
from selenium.webdriver.common.by import By

from tests.e2e.pages.base_page import BasePage


@given('que abro la ruta "{path}"')
def step_open_route(context: Any, path: str) -> None:
    """Abre una ruta especifica de la aplicacion."""
    context.page = BasePage(context.driver, context.base_url)
    context.page.open_path(path)


@then('el titulo de la pagina debe contener "{expected_title}"')
def step_verify_page_title(context: Any, expected_title: str) -> None:
    """Verifica que document.title contenga el texto esperado."""
    context.page.wait.until(lambda drv: expected_title in drv.title)
    assert expected_title in context.driver.title, (
        f"Se esperaba '{expected_title}' en el titulo, se obtuvo '{context.driver.title}'"
    )


@then('la URL debe contener "{expected_fragment}"')
def step_verify_url_contains(context: Any, expected_fragment: str) -> None:
    """Verifica que la URL actual contenga el fragmento esperado."""
    assert context.page.wait_url_contains(expected_fragment), (
        f"URL actual '{context.driver.current_url}' no contiene '{expected_fragment}'"
    )


@then('debe verse el titulo del formulario "{expected_heading}"')
def step_verify_form_heading(context: Any, expected_heading: str) -> None:
    """Verifica que el encabezado principal visible coincida con el texto esperado."""
    heading = context.page.wait_visible((By.CSS_SELECTOR, "h1"))
    assert expected_heading in heading.text, (
        f"Se esperaba '{expected_heading}', se obtuvo '{heading.text}'"
    )
