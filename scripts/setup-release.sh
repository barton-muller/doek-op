#!/usr/bin/env bash
# One-time setup for a repo made from this starter: Android signing key, GitHub secrets, GitHub Pages.
# Run it from the repo folder:  scripts/setup-release.sh [owner/repo]
# Needs: gh (logged in, with admin rights on the repo), keytool (any JDK), openssl, base64.
# Safe to run again: an existing key is reused, secrets are overwritten with the same values.
set -euo pipefail

REPO="${1:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
NAME="${REPO##*/}"
DIR="${APPDEV_SECRETS_DIR:-$HOME/.config/appdev}/android-keys"
JKS="$DIR/$NAME.jks"
ENVF="$DIR/$NAME.env"   # holds the key password and alias, chmod 600

echo "Repo:     $REPO"
echo "Keystore: $JKS (created if missing; back it up, a lost key means no in-place updates)"
read -r -p "Continue? [y/N] " ok
[ "$ok" = y ] || exit 1

mkdir -p "$DIR"; chmod 700 "$DIR"
if [ -f "$JKS" ] && [ -f "$ENVF" ]; then
  echo "Reusing the existing key."
else
  [ ! -f "$JKS" ] || { echo "$JKS exists but $ENVF is missing: restore it or remove the key."; exit 1; }
  PASS="$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-24)"
  keytool -genkeypair -keystore "$JKS" -alias "$NAME" -keyalg RSA -keysize 4096 -validity 10000 \
    -storepass "$PASS" -keypass "$PASS" -dname "CN=$NAME" >/dev/null
  ( umask 077; printf 'ANDROID_KEY_ALIAS=%s\nANDROID_KEY_PASSWORD=%s\n' "$NAME" "$PASS" > "$ENVF" )
  echo "Key created."
fi

# shellcheck disable=SC1090
. "$ENVF"
base64 < "$JKS" | tr -d '\n' | gh secret set ANDROID_KEYSTORE_BASE64 -R "$REPO"
printf '%s' "$ANDROID_KEY_PASSWORD" | gh secret set ANDROID_KEY_PASSWORD -R "$REPO"
printf '%s' "$ANDROID_KEY_ALIAS" | gh secret set ANDROID_KEY_ALIAS -R "$REPO"

# Let Actions open pull requests (the weekly starter sync) and enable GitHub Pages from Actions (ignore "already enabled")
gh api -X PUT "repos/$REPO/actions/permissions/workflow" -f default_workflow_permissions=write -F can_approve_pull_request_reviews=true >/dev/null 2>&1 || echo "Could not set the Actions pull request permission; turn it on in Settings, Actions, General."
gh api -X POST "repos/$REPO/pages" -f build_type=workflow >/dev/null 2>&1 || true

echo
echo "Done. Secrets set on $REPO: ANDROID_KEYSTORE_BASE64, ANDROID_KEY_PASSWORD, ANDROID_KEY_ALIAS."
echo "Back up $DIR (password manager or encrypted drive). Never commit it."
echo "Dry run:  gh workflow run Release -R $REPO   (then: gh run watch -R $REPO)"
echo "Release:  bump \"version\" in package.json and push to main."
