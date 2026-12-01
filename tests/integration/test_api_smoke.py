"""Pruebas base (smoke) de integracion para autenticacion y autorizacion en la API."""

from __future__ import annotations

from typing import Dict

import pytest
import requests

TIMEOUT = 10


@pytest.mark.integration
def test_login_valid_user_returns_jwt_without_password_hash(api_url: str) -> None:
    """POST /auth/login con credenciales validas devuelve token y usuario sin passwordHash."""
    response = requests.post(
        f"{api_url}/auth/login",
        json={"email": "carlos@deficcitto.com", "password": "Carlos1234"},
        timeout=TIMEOUT,
    )

    assert response.status_code == 200
    body = response.json()
    assert "token" in body and isinstance(body["token"], str)
    assert body["user"]["email"] == "carlos@deficcitto.com"
    assert body["user"]["role"] == "user"
    assert "passwordHash" not in body["user"]


@pytest.mark.integration
def test_login_invalid_password_returns_401(api_url: str) -> None:
    """POST /auth/login con contrasena incorrecta responde 401."""
    response = requests.post(
        f"{api_url}/auth/login",
        json={"email": "carlos@deficcitto.com", "password": "WrongPassword123"},
        timeout=TIMEOUT,
    )

    assert response.status_code == 401
    assert "message" in response.json()


@pytest.mark.integration
def test_auth_me_returns_authenticated_user(
    api_url: str,
    user_headers: Dict[str, str],
) -> None:
    """GET /auth/me con token valido devuelve el perfil del usuario autenticado."""
    response = requests.get(
        f"{api_url}/auth/me",
        headers=user_headers,
        timeout=TIMEOUT,
    )

    assert response.status_code == 200
    assert response.json()["email"] == "carlos@deficcitto.com"


@pytest.mark.integration
def test_plans_without_token_returns_401(api_url: str) -> None:
    """GET /plans sin token debe rechazarse con 401."""
    response = requests.get(f"{api_url}/plans", timeout=TIMEOUT)

    assert response.status_code == 401


@pytest.mark.integration
def test_users_endpoint_enforces_admin_role(
    api_url: str,
    user_headers: Dict[str, str],
    admin_headers: Dict[str, str],
) -> None:
    """GET /users responde 403 para rol user y 200 con X-Total-Count para admin."""
    user_response = requests.get(f"{api_url}/users", headers=user_headers, timeout=TIMEOUT)
    admin_response = requests.get(f"{api_url}/users", headers=admin_headers, timeout=TIMEOUT)

    assert user_response.status_code == 403
    assert admin_response.status_code == 200
    assert "X-Total-Count" in admin_response.headers
    assert len(admin_response.json()) >= 2
