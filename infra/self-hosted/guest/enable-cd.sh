#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 && $# == 2 ]]
[[ $2 =~ ^[a-z0-9._-]+/[a-z0-9._-]+$ ]]
printf 'ghcr.io/%s\n' "$2" > /opt/todo/deploy-registry
chmod 0644 /opt/todo/deploy-registry
key=$(cat "$1")
[[ $key =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ .*)?$ && $key != *$'\n'* ]]
id todo-deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/bash todo-deploy
install -o todo-deploy -g todo-deploy -m 0700 -d /home/todo-deploy/.ssh
install -m 0755 /tmp/todo-guest/ssh-deploy.sh /opt/todo/ssh-deploy.sh
printf 'from="192.168.56.40",restrict,command="/opt/todo/ssh-deploy.sh" %s\n' "$key" > /home/todo-deploy/.ssh/authorized_keys
chown todo-deploy:todo-deploy /home/todo-deploy/.ssh/authorized_keys
chmod 0600 /home/todo-deploy/.ssh/authorized_keys
tmp=$(mktemp)
trap 'rm -f "$tmp"' EXIT
printf 'todo-deploy ALL=(root) NOPASSWD: /opt/todo/deploy.sh *\n' > "$tmp"
visudo -cf "$tmp"
install -m 0440 "$tmp" /etc/sudoers.d/todo-deploy
