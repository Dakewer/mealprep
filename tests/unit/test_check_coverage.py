"""Pruebas unitarias para el validador de regresion de cobertura."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Dict

import pytest

from scripts.check_coverage import (
    build_markdown_report,
    evaluate_coverage,
    load_coverage_totals,
    main,
)


def _write_summary(
    path: Path,
    lines: float = 80.0,
    statements: float = 78.0,
    functions: float = 70.0,
    branches: float = 68.0,
) -> Path:
    payload: Dict[str, object] = {
        "total": {
            "lines": {"total": 100, "covered": int(lines), "skipped": 0, "pct": lines},
            "statements": {
                "total": 100,
                "covered": int(statements),
                "skipped": 0,
                "pct": statements,
            },
            "functions": {
                "total": 100,
                "covered": int(functions),
                "skipped": 0,
                "pct": functions,
            },
            "branches": {
                "total": 100,
                "covered": int(branches),
                "skipped": 0,
                "pct": branches,
            },
        }
    }
    path.write_text(json.dumps(payload), encoding="utf-8")
    return path


def test_load_coverage_totals_reads_all_metrics(tmp_path: Path) -> None:
    """Debe leer correctamente lines, statements, functions y branches."""
    summary_file = _write_summary(
        tmp_path / "cov.json", lines=81.5, statements=79.2, functions=71.0, branches=69.4
    )

    totals = load_coverage_totals(summary_file)

    assert totals == {
        "lines": 81.5,
        "statements": 79.2,
        "functions": 71.0,
        "branches": 69.4,
    }


def test_load_coverage_totals_raises_when_file_missing(tmp_path: Path) -> None:
    """Debe lanzar FileNotFoundError cuando el archivo no existe."""
    with pytest.raises(FileNotFoundError):
        load_coverage_totals(tmp_path / "missing.json")


def test_load_coverage_totals_raises_on_invalid_json_structure(tmp_path: Path) -> None:
    """Debe lanzar ValueError si falta la clave 'total'."""
    bad_file = tmp_path / "bad.json"
    bad_file.write_text(json.dumps({"unexpected": {}}), encoding="utf-8")

    with pytest.raises(ValueError, match="total"):
        load_coverage_totals(bad_file)


def test_evaluate_coverage_passes_when_metrics_equal_or_higher() -> None:
    """Debe aprobar si todas las metricas se mantienen iguales o suben."""
    base = {"lines": 79.4, "statements": 77.66, "functions": 68.42, "branches": 67.0}
    current = {"lines": 81.0, "statements": 79.0, "functions": 68.42, "branches": 68.5}

    passed, rows = evaluate_coverage(base, current)

    assert passed is True
    assert all(not regressed for _, _, _, _, regressed in rows)


@pytest.mark.parametrize("regressed_metric", ["lines", "statements", "functions", "branches"])
def test_evaluate_coverage_fails_when_any_metric_decreases(regressed_metric: str) -> None:
    """Debe fallar si cualquiera de las 4 metricas disminuye."""
    base = {"lines": 79.4, "statements": 77.66, "functions": 68.42, "branches": 67.0}
    current = dict(base)
    current[regressed_metric] = round(base[regressed_metric] - 0.5, 2)

    passed, rows = evaluate_coverage(base, current)

    assert passed is False
    failed_metrics = [metric for metric, _, _, _, regressed in rows if regressed]
    assert failed_metrics == [regressed_metric]


def test_main_returns_zero_and_writes_summary_when_coverage_improves(tmp_path: Path) -> None:
    """CLI retorna 0 y escribe tabla Markdown cuando la cobertura sube."""
    base_file = _write_summary(tmp_path / "base.json", lines=79.4)
    current_file = _write_summary(tmp_path / "current.json", lines=82.0)
    summary_file = tmp_path / "summary.md"

    exit_code = main(
        [
            "--base",
            str(base_file),
            "--current",
            str(current_file),
            "--summary-out",
            str(summary_file),
        ]
    )

    assert exit_code == 0
    content = summary_file.read_text(encoding="utf-8")
    assert "APROBADA" in content
    assert "+2.60%" in content


def test_main_returns_one_when_coverage_drops(tmp_path: Path) -> None:
    """CLI retorna 1 cuando alguna metrica disminuye."""
    base_file = _write_summary(tmp_path / "base.json", branches=67.0)
    current_file = _write_summary(tmp_path / "current.json", branches=65.5)

    exit_code = main(["--base", str(base_file), "--current", str(current_file)])

    assert exit_code == 1


def test_build_markdown_report_marks_regression() -> None:
    """El reporte Markdown debe indicar claramente RECHAZADA ante una regresion."""
    report = build_markdown_report(
        passed=False,
        rows=[("lines", 80.0, 78.0, -2.0, True)],
    )

    assert "RECHAZADA" in report
    assert "FALLA (bajo)" in report
