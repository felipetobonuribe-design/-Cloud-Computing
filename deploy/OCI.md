# Despliegue en Oracle Cloud Infrastructure

Guía completa desde una cuenta nueva hasta la aplicación respondiendo en una IP pública.
Todo lo que se usa acá cabe dentro de los recursos **Always Free** de OCI.

---

## 1. Crear la instancia de cómputo

En la consola de OCI: **Compute → Instances → Create instance**.

| Campo | Valor recomendado | Por qué |
|---|---|---|
| Name | `agente-rips` | — |
| Image | Canonical Ubuntu 24.04 | La guía asume `apt` y el usuario `ubuntu` |
| Shape | `VM.Standard.A1.Flex` — 1 OCPU, 6 GB RAM | Está en Always Free y sobra para este servicio |
| VCN | Crear una nueva con subred pública | La instancia necesita IP pública |
| Public IP | Asignar | Es la forma de llegar a la app |
| SSH keys | Generar y **descargar la llave privada** | Sin esto no hay forma de entrar |

> Si la shape Ampere aparece sin capacidad, probá `VM.Standard.E2.1.Micro` o cambiá de
> dominio de disponibilidad. Es una limitación de capacidad regional, no de la cuenta.

Anotá la **IP pública** cuando termine de aprovisionar.

---

## 2. Abrir el puerto en la red virtual

Este es el paso que más se olvida. Hay **dos** firewalls y hay que abrir los dos.

**Firewall de la nube (Security List):**

1. **Networking → Virtual Cloud Networks →** tu VCN **→ Security Lists → Default Security List**
2. **Add Ingress Rules**
3. Configurar:
   - Stateless: no
   - Source Type: CIDR
   - Source CIDR: `0.0.0.0/0`
   - IP Protocol: TCP
   - Destination Port Range: `80`
4. Guardar.

El **firewall del host** (iptables dentro de la máquina) lo abre el script de instalación
del paso 4. Si preferís hacerlo a mano:

```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo netfilter-persistent save
```

---

## 3. Conectarse por SSH

```bash
chmod 400 ~/Descargas/ssh-key-agente.key
ssh -i ~/Descargas/ssh-key-agente.key ubuntu@TU_IP_PUBLICA
```

---

## 4. Instalar la aplicación

```bash
# Traer solo el script de instalación
curl -fsSL https://raw.githubusercontent.com/USUARIO/REPO/main/deploy/instalar.sh -o instalar.sh
sudo bash instalar.sh https://github.com/USUARIO/REPO.git
```

El script instala Node.js 22, clona el repositorio en `/opt/agente-rips`, instala
dependencias, construye el índice, registra el servicio en systemd, configura nginx como
proxy inverso y abre el puerto 80 en iptables.

### Cargar la API key

```bash
sudo nano /opt/agente-rips/.env
# completar GROQ_API_KEY=...
sudo systemctl restart agente
```

### Verificar

```bash
sudo systemctl status agente
curl -s localhost:3000/api/salud
```

Abrí `http://TU_IP_PUBLICA` en el navegador.

---

## 5. Instalación manual (alternativa al script)

<details>
<summary>Desplegar paso a paso</summary>

```bash
# Node.js 22
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs git nginx

# Proyecto
sudo git clone https://github.com/USUARIO/REPO.git /opt/agente-rips
sudo chown -R ubuntu:ubuntu /opt/agente-rips
cd /opt/agente-rips
npm ci --omit=dev
cp .env.example .env && nano .env
npm run ingest

# Servicio
sudo cp deploy/agente.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now agente

# Proxy inverso
sudo cp deploy/nginx.conf /etc/nginx/sites-available/agente
sudo ln -sf /etc/nginx/sites-available/agente /etc/nginx/sites-enabled/agente
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl restart nginx
```

</details>

---

## 6. Alternativa con Docker

Si preferís contenedores en la misma instancia:

```bash
sudo apt-get install -y docker.io docker-compose-v2
sudo usermod -aG docker ubuntu && newgrp docker
cd /opt/agente-rips
cp .env.example .env && nano .env
docker compose up -d --build
docker compose logs -f
```

El índice se construye durante el build de la imagen. Si cambiás documentos:

```bash
docker compose exec agente npm run ingest
docker compose restart agente
```

---

## 7. HTTPS con dominio propio (opcional)

Con un dominio apuntando a la IP pública:

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d tudominio.com
```

Antes hay que abrir también el puerto 443 en la Security List y en iptables.

---

## 8. Operación

| Necesidad | Comando |
|---|---|
| Ver logs en vivo | `sudo journalctl -u agente -f` |
| Reiniciar | `sudo systemctl restart agente` |
| Actualizar el código | `cd /opt/agente-rips && sudo -u ubuntu git pull && npm ci --omit=dev && sudo systemctl restart agente` |
| Agregar documentos | copiar a `data/docs/`, correr `npm run ingest`, reiniciar |
| Recargar el índice sin reiniciar | `curl -X POST localhost:3000/api/reindexar` |
| Verificar todo | `npm run check` |

---

## 9. Problemas frecuentes

**La página no carga y el navegador queda colgado.**
Casi siempre es la Security List de la VCN. Comprobá desde la instancia con
`curl -I localhost` — si responde ahí pero no desde afuera, el problema es de red, no de la app.

**`systemctl status agente` muestra el servicio en bucle de reinicio.**
`sudo journalctl -u agente -n 50` muestra la causa. Las dos más comunes: falta el archivo
`.env`, o no se corrió `npm run ingest` y no existe `data/indice.json`.

**El agente responde que no encuentra información.**
Verificá que la indexación levantó texto: `npm run check`. Un PDF escaneado como imagen
no tiene texto extraíble y necesita OCR previo.

**502 Bad Gateway en nginx.**
El proceso de Node no está corriendo. `sudo systemctl restart agente`.

**Cambié la API key y sigue fallando.**
`systemd` lee el `.env` al arrancar el servicio, no en caliente:
`sudo systemctl restart agente`.
