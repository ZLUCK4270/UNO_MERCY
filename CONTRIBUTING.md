# Guía de Contribución y Calidad — `UNO_MERCY` (Trabajo Grupal)

Este repositorio es un proyecto **colaborativo y Open Source**. Para mantener la estabilidad entre todos los integrantes del equipo, aplicamos una política estricta de validación antes de cada commit.

---

## 1. Regla de Oro: Testeo Obligatorio Antes de Commit

> **PROHIBIDO hacer `git commit` o `git push` sin haber ejecutado y aprobado todas las pruebas.**
> Si los tests fallan, no compilan o no hay entorno para ejecutarlos, **NO PROCEDER con el commit**.

Todo cambio debe pasar sin errores:
1. Formato estándar (`cargo fmt --all -- --check`)
2. Análisis estático sin advertencias (`cargo clippy --workspace --all-targets -- -D warnings`)
3. Suite completa de pruebas (`cargo test --workspace`)

*(Cuando se agregue el frontend en Fase 3, se sumarán las pruebas y typecheck de TypeScript/React al mismo gate.)*

---

## 2. Configuración Inicial Obligatoria (Cada Integrante)

Al inicializar o clonar el repositorio por primera vez, activa los hooks compartidos del proyecto:

```powershell
# Si el repositorio aún no ha sido inicializado localmente:
git init

# Activa el hook pre-commit versionado en .githooks/
git config core.hooksPath .githooks
```

En Linux/macOS, asegúrate de dar permisos de ejecución a los scripts y al hook:

```bash
chmod +x .githooks/pre-commit scripts/check.sh
```

Con `core.hooksPath .githooks` activado, **Git bloqueará automáticamente cualquier `git commit`** si falta `cargo` o si falla el formato, `clippy` o algún test.

---

## 3. Scripts de Validación Manual

Antes de intentar un commit (o durante el desarrollo), ejecuta el script correspondiente a tu sistema operativo:

- **Windows (PowerShell):**
  ```powershell
  .\scripts\check.ps1
  ```
- **Linux / macOS (Bash):**
  ```bash
  ./scripts/check.sh
  ```

Solo cuando veas el mensaje **`APROBADO PARA COMMIT`** podrás ejecutar `git commit`.

---

## 4. Flujo de Ramas y Commits del Equipo

### Ramas principales
- `main`: Código estable de producción / entregas validadas por fase. **Nunca hacer push directo.**
- `dev`: Rama de integración del equipo donde convergen los Pull Requests revisados.

### Ramas de trabajo
Crea siempre una rama desde `dev` (o `main` al inicio):
- `feat/<descripcion-corta>` — Nueva funcionalidad (ej. `feat/fase-2-ws-server`)
- `fix/<descripcion-corta>` — Corrección de bug (ej. `fix/mercy-rule-tiebreak`)
- `test/<descripcion-corta>` — Nuevos tests unitarios o de integración
- `docs/<descripcion-corta>` — Documentación y registro de avances

### Convención de Commits (Conventional Commits)
- `feat(uno): ...`
- `feat(server): ...`
- `fix(engine): ...`
- `test(uno): ...`
- `docs: ...`
- `chore(ci): ...`

---

## 5. Checklist Obligatorio antes de Abrir un Pull Request

- [ ] Ejecuté `.\scripts\check.ps1` (o `./scripts/check.sh`) después de mi último cambio y todo pasó al 100%.
- [ ] Si agregué reglas o lógica nueva, incluí sus tests unitarios correspondientes.
- [ ] Actualicé [`docs/REGISTRO_AVANCES.md`](docs/REGISTRO_AVANCES.md) explicando qué cambió, qué archivos se tocaron y pegando el resultado de los tests.
- [ ] No incluí archivos temporales, bases de datos locales (`*.db`) ni secretos.

---

## 6. Comandos de Referencia por Fase

### Fase 1 (Actual — Motor Core y UNO No Mercy)
```powershell
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
cargo run -p game-uno-nomercy --bin uno-cli
```

### Fase 2 (Próxima — Servidor Axum + WebSockets)
Se añadirá `crates/server` al workspace y sus tests de integración de salas/WebSocket se ejecutarán automáticamente dentro de `cargo test --workspace`.

### Fase 3 (Futura — App Tauri v2 + React)
Se añadirá validación de frontend (`npm run typecheck`, `npm run lint`, `npm test` / `npm run build`) en los scripts `check.*` y en `.github/workflows/ci.yml`.
