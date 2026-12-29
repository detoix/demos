#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
root=$PWD
revision=$(<aezakmi.rev)
[[ $revision =~ ^[0-9a-f]{40}$ ]] || { echo "Invalid engine revision" >&2; exit 1; }

# Recreate the local sibling layout entirely inside the Pages checkout.
work=$(mktemp -d "$root/.pages-XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/aezakmi" "$work/site"
cp -R package.json package-lock.json vite.config.js ProcThreeTree-LICENSE.txt scenes "$work/site/"

# Keep credentials out of process arguments, dependency scripts and browser bundles.
auth=()
if [[ -n ${AEZAKMI_READ_TOKEN:-} ]]; then
	auth=(--header @-)
fi
token=${AEZAKMI_READ_TOKEN:-}
unset AEZAKMI_READ_TOKEN
printf 'Authorization: Bearer %s\n' "$token" |
	curl --fail --silent --show-error --location --proto '=https' --retry 2 "${auth[@]}" \
		"https://api.github.com/repos/detoix/aezakmi/tarball/$revision" |
	tar -xz --strip-components=1 -C "$work/aezakmi"
unset token

(cd "$work/aezakmi" && npm ci --no-audit --no-fund)
cd "$work/site"
npm ci --no-audit --no-fund
npm run build -- --outDir "$root/dist"
