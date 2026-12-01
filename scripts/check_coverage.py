"""Compara metricas de cobertura entre la rama base y la rama actual.

Falla con codigo de salida 1 si cualquiera de las metricas
(lines, statements, functions, branches) disminuye respecto a la base.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Dict, List, Tuple

METRICS: Tuple[str, ...] = ("lines", "statements", "functions", "branches")


def load_coverage_totals(file_path: Path) -> Dict[str, float]:
    """Lee los porcentajes totales de un archivo coverage-summary.json de Vitest."""
    if not file_path.exists():
        raise FileNotFoundError(f"No se encontro el archivo de cobertura: {file_path}")

    with file_path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)

    total = data.get("total")
    if not isinstance(total, dict):
        raise ValueError(f"Formato invalido en {file_path}: falta la clave 'total'.")

    totals: Dict[str, float] = {}
    for metric in METRICS:
        metric_data = total.get(metric)
        if not isinstance(metric_data, dict) or "pct" not in metric_data:
            raise ValueError(
                f"Formato invalido en {file_path}: falta '{metric}.pct'."
            )
        totals[metric] = float(metric_data["pct"])
    return totals


def evaluate_coverage(
    base_totals: Dict[str, float],
    current_totals: Dict[str, float],
    tolerance: float = 0.0,
) -> Tuple[bool, List[Tuple[str, float, float, float, bool]]]:
    """Evalua si alguna metrica de cobertura disminuyo respecto a la base."""
    rows: List[Tuple[str, float, float, float, bool]] = []
    passed = True

    for metric in METRICS:
        base_pct = base_totals[metric]
        current_pct = current_totals[metric]
        delta = round(current_pct - base_pct, 2)
        regressed = (current_pct + tolerance) < base_pct
        if regressed:
            passed = False
        rows.append((metric, base_pct, current_pct, delta, regressed))

    return passed, rows


def build_markdown_report(
    passed: bool,
    rows: List[Tuple[str, float, float, float, bool]],
) -> str:
    """Construye una tabla Markdown con la comparativa de cobertura."""
    status_header = (
        "### Cobertura de codigo: APROBADA"
        if passed
        else "### Cobertura de codigo: RECHAZADA (disminucion detectada)"
    )
    lines = [
        status_header,
        "",
        "| Metrica | Base (%) | Actual (%) | Cambio | Estado |",
        "| --- | ---: | ---: | ---: | --- |",
    ]
    for metric, base_pct, current_pct, delta, regressed in rows:
        if regressed:
            state = "FALLA (bajo)"
        elif delta > 0:
            state = "OK (subio)"
        else:
            state = "OK (sin cambio)"
        sign = "+" if delta > 0 else ""
        lines.append(
            f"| {metric} | {base_pct:.2f}% | {current_pct:.2f}% | "
            f"{sign}{delta:.2f}% | {state} |"
        )
    lines.append("")
    return "\n".join(lines)


def parse_args(argv: List[str] | None = None) -> argparse.Namespace:
    """Parsea argumentos de linea de comandos."""
    parser = argparse.ArgumentParser(
        description="Valida que las metricas de cobertura de codigo no disminuyan."
    )
    parser.add_argument(
        "--base",
        required=True,
        type=Path,
        help="Ruta al coverage-summary.json de la rama base.",
    )
    parser.add_argument(
        "--current",
        required=True,
        type=Path,
        help="Ruta al coverage-summary.json actual del PR.",
    )
    parser.add_argument(
        "--tolerance",
        type=float,
        default=0.0,
        help="Tolerancia maxima permitida en puntos porcentuales (default: 0.0).",
    )
    parser.add_argument(
        "--summary-out",
        type=Path,
        default=None,
        help="Archivo opcional (ej. GITHUB_STEP_SUMMARY) donde anexar el reporte Markdown.",
    )
    return parser.parse_args(argv)


def main(argv: List[str] | None = None) -> int:
    """Punto de entrada CLI."""
    args = parse_args(argv)
    base_totals = load_coverage_totals(args.base)
    current_totals = load_coverage_totals(args.current)
    passed, rows = evaluate_coverage(
        base_totals,
        current_totals,
        tolerance=args.tolerance,
    )
    report = build_markdown_report(passed, rows)
    print(report)

    if args.summary_out is not None:
        args.summary_out.parent.mkdir(parents=True, exist_ok=True)
        with args.summary_out.open("a", encoding="utf-8") as handle:
            handle.write(report + "\n")

    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
