## Descripcion del cambio
<!-- Explica brevemente que agrega, corrige o documenta este Pull Request -->

## Tipo de cambio
- [ ] Nueva funcionalidad (`feat`)
- [ ] Correccion de error (`fix`)
- [ ] Pruebas unitarias / integracion / sistema (`test`)
- [ ] Documentacion (`docs`)
- [ ] CI/CD, linter o configuracion (`chore`)

## Como probarlo
1.
2.
3.

## Checklist antes de solicitar revision
- [ ] Corre el linter sin errores (`npm run lint:api`, `npm run typecheck`, `pylint --rcfile=.pylintrc scripts tests`)
- [ ] Pasan las pruebas unitarias (`npm run test:ci` y `pytest tests/unit/`)
- [ ] Pasan las pruebas de integracion si aplica (`pytest tests/integration/`)
- [ ] La cobertura de codigo se mantiene igual o sube (no disminuye)
- [ ] Asigne al menos un revisor del equipo
