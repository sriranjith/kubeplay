#!/usr/bin/env bash
set -euo pipefail

version=v24.23.0
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"

if [ "$#" -eq 0 ]; then
  set -- macos-arm64 macos-x64 linux-x64 linux-arm64
fi

stage=$(mktemp -d)
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$stage"' EXIT
base="https://nodejs.org/dist/$version"
curl --fail --location --silent --show-error --retry 3 "$base/SHASUMS256.txt" -o "$stage/checksums"
mkdir -p dist/downloads

for target in "$@"; do
  case "$target" in
    macos-arm64|macos-x64) platform=darwin; extension=tar.gz ;;
    linux-arm64|linux-x64) platform=linux; extension=tar.xz ;;
    *) echo "Unknown launcher target: $target" >&2; exit 1 ;;
  esac

  distribution="node-$version-$platform-${target#*-}"
  archive="$distribution.$extension"
  curl --fail --location --silent --show-error --retry 3 "$base/$archive" -o "$stage/$archive"
  (
    cd "$stage"
    checksum=$(awk -v name="$archive" '$2 == name { print $1 }' checksums)
    if [ -z "$checksum" ]; then echo "No published checksum for $archive" >&2; exit 1; fi
    printf '%s  %s\n' "$checksum" "$archive" | shasum -a 256 -c -
    tar -xf "$archive" "$distribution/bin/node" "$distribution/LICENSE"
  )

  package="$stage/$target/Kubeplay"
  if [ "$platform" = darwin ]; then
    app="$package/Start Kubeplay.app/Contents"
    bundle="$app/Resources/kubeplay"
    mkdir -p "$app/MacOS" "$bundle"
    cp scripts/launcher-info.plist "$app/Info.plist"
    cp scripts/start-kubeplay.sh "$app/MacOS/start-kubeplay"
    cp scripts/start-kubeplay.sh "$package/Start Kubeplay (Terminal).command"
    chmod 755 "$app/MacOS/start-kubeplay" "$package/Start Kubeplay (Terminal).command"
  else
    bundle="$package"
    mkdir -p "$bundle"
    cp scripts/start-kubeplay.sh "$bundle/Start Kubeplay"
    chmod 755 "$bundle/Start Kubeplay"
  fi

  mkdir -p "$bundle/runtime" "$bundle/server" "$bundle/src/practice" "$bundle/site"
  cp "$stage/$distribution/bin/node" "$bundle/runtime/node"
  cp "$stage/$distribution/LICENSE" "$bundle/runtime/Node-LICENSE.txt"
  cp server/launch.mjs server/local-practice.mjs "$bundle/server/"
  printf '%s\n' '{"type":"module"}' > "$bundle/package.json"
  cp src/practice/workflow.ts "$bundle/src/practice/"
  cp -R dist-local/. "$bundle/site/"
  mv "$bundle/site/local-practice.html" "$bundle/site/index.html"

  cat > "$package/Start Here.txt" <<'GUIDE'
Kubeplay Guided Practice

Extract the ZIP to a folder on your computer and open Start Kubeplay. On Linux,
choose Run as a program in your file manager if asked. Kubeplay opens the local
walkthrough in your default browser and needs a Docker-compatible runtime.

If your browser does not open, go to http://127.0.0.1:43157/ and check that
Start Kubeplay is still running. On macOS there is also a Terminal launcher.
Opening it starts the same browser page without entering any commands.

The first setup downloads tools and container images. Guided Practice stores
cluster credentials and progress on this computer. You can remove its practice
cluster from the Local setup section of the walkthrough.
GUIDE

  (
    cd "$stage/$target"
    zip -q -r "$stage/kubeplay-$target.zip" Kubeplay
  )
  mv "$stage/kubeplay-$target.zip" "$root/dist/downloads/"
done
