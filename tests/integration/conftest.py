"""Fixtures compartidos para las pruebas de integracion contra la API REST."""

from __future__ import annotations

import os
from typing import Callable, Dict

import pytest
import requests

DEFAULT_API_URL = "http://localhost:3000"
REQUEST_TIMEOUT = 10


@pytest.fixture(scope="session")
def api_url() -> str:
    """URL base de la API Express + json-server."""
    return os.getenv("API_BASE_URL", DEFAULT_API_URL).rstrip("/")


@pytest.fixture(scope="session")
def login_as(api_url: str) -> Callable[[str, str], Dict[str, object]]:
    """Inicia sesion contra POST /auth/login y devuelve el JSON {token, user}."""

    def _login(email: str, password: str) -> Dict[str, object]:
        response = requests.post(
            f"{api_url}/auth/login",
            json={"email": email, "password": password},
            timeout=REQUEST_TIMEOUT,
        )
        assert response.status_code == 200, (
            f"Fallo login para {email}: {response.status_code} {response.text}"
        )
        return response.json()

    return _login


@pytest.fixture(scope="session")
def user_headers(login_as: Callable[[str, str], Dict[str, object]]) -> Dict[str, str]:
    """Cabeceras Authorization de usuario estandar (carlos@deficcitto.com)."""
    data = login_as("carlos@deficcitto.com", "Carlos1234")
    return {"Authorization": f"Bearer {data['token']}"}


@pytest.fixture(scope="session")
def admin_headers(login_as: Callable[[str, str], Dict[str, object]]) -> Dict[str, str]:
    """Cabeceras Authorization de administrador (admin@deficcitto.com)."""
    data = login_as("admin@deficcitto.com", "Admin1234")
    return {"Authorization": f"Bearer {data['token']}"}
