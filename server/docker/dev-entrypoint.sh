#!/bin/sh
set -eu

# Keep Maven's own JVM free of JDWP options so only the forked Spring Boot app binds the debug port.
APP_JVM_ARGS="${SERVER_JVM_ARGS:-${JAVA_TOOL_OPTIONS:-}}"
unset JAVA_TOOL_OPTIONS

mkdir -p target
touch target/.compile-stamp

mvn -B compile

(
  while true; do
    sleep 2
    if [ -n "$(find src -type f -newer target/.compile-stamp 2>/dev/null | head -n 1)" ]; then
      touch target/.compile-stamp
      mvn -B compile || true
    fi
  done
) &
WATCHER_PID=$!
trap 'kill "$WATCHER_PID" 2>/dev/null || true' EXIT INT TERM

if [ -n "$APP_JVM_ARGS" ]; then
  exec mvn -B spring-boot:run -Dspring-boot.run.jvmArguments="$APP_JVM_ARGS"
fi

exec mvn -B spring-boot:run
