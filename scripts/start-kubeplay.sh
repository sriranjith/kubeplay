#!/bin/sh
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
if [ -d "$here/../Resources/kubeplay" ]; then
  here=$(CDPATH= cd -- "$here/../Resources/kubeplay" && pwd)
elif [ -d "$here/Start Kubeplay.app/Contents/Resources/kubeplay" ]; then
  here=$(CDPATH= cd -- "$here/Start Kubeplay.app/Contents/Resources/kubeplay" && pwd)
fi
export PATH="/opt/homebrew/bin:/usr/local/bin:${HOME}/.orbstack/bin:${PATH:-/usr/bin:/bin}"
log_dir="${HOME}/.kubeplay"
mkdir -p "$log_dir"
exec "$here/runtime/node" "$here/server/launch.mjs" >> "$log_dir/launcher.log" 2>&1
