#!/usr/bin/env bash
# Instalacion del agente en una instancia Ubuntu de OCI Compute.
# Uso:  sudo bash instalar.sh https://github.com/USUARIO/REPO.git
set -euo pipefail

REPO="${1:-}"
DESTINO="/opt/agente-rips"
USUARIO="ubuntu"

if [[ -z "$REPO" ]]; then
  echo "Falta la URL del repositorio."
  echo "Uso: sudo bash instalar.sh https://github.com/USUARIO/REPO.git"
  exit 1
fi

echo "==> Actualizando paquetes"
apt-get update -qq
apt-get install -y -qq git nginx curl ca-certificates

echo "==> Instalando Node.js 22"
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -qq nodejs
fi
node -v

echo "==> Clonando el proyecto en $DESTINO"
rm -rf "$DESTINO"
git clone --depth 1 "$REPO" "$DESTINO"
chown -R "$USUARIO":"$USUARIO" "$DESTINO"

echo "==> Instalando dependencias"
sudo -u "$USUARIO" bash -c "cd $DESTINO && npm ci --omit=dev"

if [[ ! -f "$DESTINO/.env" ]]; then
  cp "$DESTINO/.env.example" "$DESTINO/.env"
  chown "$USUARIO":"$USUARIO" "$DESTINO/.env"
  chmod 600 "$DESTINO/.env"
  echo "!! Se creo $DESTINO/.env desde la plantilla."
  echo "!! Editalo y carga tu API key antes de continuar:  sudo nano $DESTINO/.env"
fi

echo "==> Indexando la base de conocimiento"
sudo -u "$USUARIO" bash -c "cd $DESTINO && npm run ingest"

echo "==> Configurando el servicio"
cp "$DESTINO/deploy/agente.service" /etc/systemd/system/agente.service
systemctl daemon-reload
systemctl enable --now agente

echo "==> Configurando nginx"
cp "$DESTINO/deploy/nginx.conf" /etc/nginx/sites-available/agente
ln -sf /etc/nginx/sites-available/agente /etc/nginx/sites-enabled/agente
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl restart nginx

echo "==> Abriendo el puerto 80 en el firewall del host"
# Las imagenes Ubuntu de OCI traen reglas iptables restrictivas por defecto.
iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
apt-get install -y -qq iptables-persistent >/dev/null 2>&1 || true
netfilter-persistent save >/dev/null 2>&1 || true

echo
echo "Listo. Estado del servicio:"
systemctl --no-pager --lines=5 status agente || true
echo
echo "Falta abrir el puerto 80 en la Security List de la VCN desde la consola de OCI."
