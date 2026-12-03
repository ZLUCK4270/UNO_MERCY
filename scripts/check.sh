#!/usr/bin/env bash
set -euo pipefail

echo "============================================================"
echo " UNO_MERCY - Validación Obligatoria Pre-Commit (Linux/macOS)"
echo "============================================================"

if ! command -v cargo >/dev/null 2>&1; then
  echo ""
  echo "[BLOQUEADO: NO HACER COMMIT] 'cargo' no está instalado o no está en el PATH."
  echo "Instala Rust desde https://rustup.rs y vuelve a ejecutar este script."
  exit 1
fi

echo "[1/3] Verificando formato (cargo fmt --all -- --check)..."
if cargo fmt --version >/dev/null 2>&1; then
  if ! cargo fmt --all -- --check; then
    echo ""
    echo "[BLOQUEADO: NO HACER COMMIT] Ejecuta 'cargo fmt --all' para corregir el formato."
    exit 1
  fi
else
  echo "[AVISO] rustfmt no disponible localmente; continuando..."
fi

echo "[2/3] Verificando linter (cargo clippy --workspace --all-targets -- -D warnings)..."
if cargo clippy --version >/dev/null 2>&1; then
  if ! cargo clippy --workspace --all-targets -- -D warnings; then
    echo ""
    echo "[BLOQUEADO: NO HACER COMMIT] Clippy encontró problemas."
    exit 1
  fi
else
  echo "[AVISO] clippy no disponible localmente; CI lo ejecutará."
fi

echo "[3/3] Ejecutando tests del workspace (cargo test --workspace)..."
if ! cargo test --workspace; then
  echo ""
  echo "[BLOQUEADO: NO HACER COMMIT] Fallaron uno o más tests."
  exit 1
fi

echo ""
echo "[APROBADO PARA COMMIT] Todos los tests y checks pasaron correctamente."
