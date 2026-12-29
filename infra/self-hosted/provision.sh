#!/usr/bin/env bash
set -euo pipefail
role=$1 origin=$2
if [[ $role == todo-data || $role == todo-app ]]; then
  mapfile -t credentials < /tmp/todo-guest/credentials
  rm -f /tmp/todo-guest/credentials
  if [[ $role == todo-data ]]; then
    admin=${credentials[0]}
  fi
  app=${credentials[-2]}
  redis=${credentials[-1]}
  app=${app%$'\r'}
  redis=${redis%$'\r'}
  admin=${admin:-}
  admin=${admin%$'\r'}
fi
export DEBIAN_FRONTEND=noninteractive
install -d -m 0755 /opt/todo
apt-get update
apt-get install -y ca-certificates curl

case "$role" in
  todo-edge)
    apt-get install -y nginx
    install -m 0644 /tmp/todo-guest/nginx.conf /etc/nginx/sites-available/default
    nginx -t
    systemctl enable --now nginx
    systemctl reload nginx
    exit 0 ;;
  todo-runner)
    apt-get install -y openssh-client git
    exit 0 ;;
  todo-app|todo-data) ;;
  *) exit 1 ;;
esac

if ! docker compose version >/dev/null 2>&1; then
  install -d -m 0755 /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu %s stable\n' \
    "$(dpkg --print-architecture)" "$VERSION_CODENAME" > /etc/apt/sources.list.d/docker.list
  apt-get update
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker
install -m 0755 /tmp/todo-guest/filter.sh /opt/todo/filter.sh
install -d /etc/systemd/system/docker.service.d
printf '[Service]\nExecStartPost=/opt/todo/filter.sh %s\n' "$role" > /etc/systemd/system/docker.service.d/todo-filter.conf
systemctl daemon-reload
/opt/todo/filter.sh "$role"

cd /opt/todo
umask 077
if [[ $role == todo-data ]]; then
  install -m 0644 /tmp/todo-guest/data.yml data.yml
  install -m 0644 /tmp/todo-init.sql init.sql
  printf 'POSTGRES_PASSWORD=%s\nAPP_DB_PASSWORD=%s\nREDIS_PASSWORD=%s\n' "$admin" "$app" "$redis" > .env
  docker compose -f data.yml up -d --wait
else
  install -m 0644 /tmp/todo-guest/app.yml app.yml
  install -m 0644 /tmp/todo-guest/build.yml build.yml
  install -m 0755 /tmp/todo-guest/deploy.sh deploy.sh
  printf 'TODO_ORIGIN=%s\nDATABASE_URL=postgresql://todo_app:%s@192.168.57.30:5432/todos\nREDIS_URL=redis://:%s@192.168.57.30:6379/0\nBACKEND_IMAGE=todo-backend:local\nFRONTEND_IMAGE=todo-frontend:local\n' "$origin" "$app" "$redis" > .env
  # Optional settings are provisioned separately on the VM, never copied from the repository.
  if [[ -f runtime.env ]]; then
    chmod 600 runtime.env
    while IFS= read -r line || [[ -n $line ]]; do
      case "$line" in
        SMTP_HOST=*|SMTP_FROM=*|SMTP_USERNAME=*|SMTP_PASSWORD=*|\
        MFA_KEY=*|TURNSTILE_SITE_KEY=*|TURNSTILE_SECRET_KEY=*|CALENDAR_CLIENT_ID=*|PLANNER_AI_URL=*|PLANNER_AI_KEY=*|PLANNER_AI_MODEL=*|VAPID_PKCS8=*|VAPID_CONTACT=*) printf '%s\n' "$line" >> .env ;;
      esac
    done < runtime.env
  fi
  if [[ -s current.env ]]; then
    docker compose --env-file .env --env-file current.env -f app.yml up -d --no-build
  else
    docker compose -f app.yml -f build.yml build
    docker compose -f app.yml up -d --no-build
  fi
fi
