#!/usr/bin/env bash
set -euo pipefail
role=$1
chain=TODO-ALLOW
iptables -w -N "$chain" 2>/dev/null || true
iptables -w -F "$chain"
case "$role" in
  todo-app) rules=("192.168.56.20 8080 192.168.56.10") ;;
  todo-data) rules=("192.168.57.30 5432 192.168.57.20" "192.168.57.30 6379 192.168.57.20") ;;
  *) exit 1 ;;
esac
for rule in "${rules[@]}"; do
  read -r ip port allowed <<< "$rule"
  iptables -w -A "$chain" -p tcp ! -s "$allowed" -m conntrack --ctorigdst "$ip" --ctorigdstport "$port" --ctdir ORIGINAL -j DROP
done
iptables -w -C DOCKER-USER -j "$chain" 2>/dev/null || iptables -w -I DOCKER-USER 1 -j "$chain"
