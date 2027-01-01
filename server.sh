#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
RUNTIME_DIR="$ROOT_DIR/.runtime"
PID_FILE="$RUNTIME_DIR/server.pid"
LOG_FILE="$RUNTIME_DIR/server.log"
PORT="${PORT:-4173}"
HOST="${HOST:-127.0.0.1}"
PYTHON="${PYTHON:-$ROOT_DIR/.venv/bin/python}"

is_running() {
  [[ -f "$PID_FILE" ]] || return 1
  local pid
  pid="$(<"$PID_FILE")"
  [[ "$pid" =~ ^[1-9][0-9]*$ ]] || return 1
  kill -0 "$pid" 2>/dev/null
}

start_server() {
  if is_running; then
    echo "Echoes of Vanta server is already running (PID $(<"$PID_FILE"))"
    return 0
  fi

  if [[ ! -x "$PYTHON" ]]; then
    echo "Python executable not found: $PYTHON" >&2
    exit 1
  fi

  mkdir -p "$RUNTIME_DIR"
  rm -f "$PID_FILE"
  nohup "$PYTHON" -m http.server "$PORT" --bind "$HOST" \
    >"$LOG_FILE" 2>&1 < /dev/null &
  echo $! > "$PID_FILE"
  sleep 0.2

  if is_running; then
    echo "Started Echoes of Vanta server at http://$HOST:$PORT/ (PID $(<"$PID_FILE"))"
    echo "Log: $LOG_FILE"
  else
    echo "Server failed to start. Check $LOG_FILE" >&2
    rm -f "$PID_FILE"
    exit 1
  fi
}

stop_server() {
  if ! is_running; then
    rm -f "$PID_FILE"
    echo "Echoes of Vanta server is not running"
    return 0
  fi

  local pid
  pid="$(<"$PID_FILE")"
  kill "$pid"
  for _ in {1..20}; do
    kill -0 "$pid" 2>/dev/null || break
    sleep 0.1
  done
  rm -f "$PID_FILE"
  echo "Stopped Echoes of Vanta server (PID $pid)"
}

server_status() {
  if ! is_running; then
    echo "Echoes of Vanta server is not running"
    return 1
  fi

  echo "Echoes of Vanta server is running (PID $(<"$PID_FILE"))"
  echo "Log: $LOG_FILE"
}

case "${1:-}" in
  start) start_server ;;
  stop) stop_server ;;
  restart) stop_server; start_server ;;
  status) server_status ;;
  *)
    echo "Usage: $0 {start|stop|restart|status}" >&2
    exit 2
    ;;
esac
