# Agente de conocimiento para facturación en salud

Agente de IA que responde preguntas en lenguaje natural sobre una base documental en
**PDF y CSV**, citando el fragmento exacto que sustenta cada afirmación.

Proyecto desarrollado como challenge final del programa **ONE (Oracle Next Education)** —
Track **Tech AI Builder**, desplegado en **Oracle Cloud Infrastructure**.

<!-- Reemplazá por tu URL real después del despliegue -->
**Aplicación en producción:** http://TU_IP_PUBLICA

---

## El problema

El área de facturación de una IPS trabaja contra un cuerpo documental que crece y cambia:
manuales internos, catálogos de códigos de error, instructivos de radicación, circulares.
Cuando el portal de una entidad responsable de pago devuelve un rechazo con un código como
`RVC063`, la persona que lo recibe tiene que saber en qué documento está definido, qué
significa y qué acción correctiva aplica. En la práctica se resuelve preguntándole a quien
lleva más tiempo en el área, y ese conocimiento no queda en ningún lado.

Este agente convierte esos documentos en algo consultable en lenguaje natural. La diferencia
con preguntarle a un chatbot genérico es que **solo responde con lo que está en los
documentos cargados**, muestra de dónde sacó cada dato, y dice explícitamente cuándo la
respuesta no está en la base en vez de inventarla. En un dominio regulatorio esa distinción
no es un detalle: una respuesta inventada sobre un plazo de radicación o un código CUPS
produce un rechazo real y plata que no entra.

---

## Arquitectura

```mermaid
flowchart TB
    U([Usuario]) -->|pregunta en lenguaje natural| F[Interfaz web<br/>HTML · CSS · JS]
    F -->|POST /api/preguntar| S[Servidor Express]
    S --> A{{Agente<br/>ciclo de razonamiento}}

    A <-->|function calling| M[Modelo de lenguaje<br/>Groq · OCI GenAI · Gemini]
    A --> H1[buscar_base_conocimiento]
    A --> H2[listar_documentos]
    A -.opcional.-> H3[buscar_web]

    H1 --> R[Recuperador BM25<br/>índice en memoria]
    R --> I[(data/indice.json)]

    D[/data/docs<br/>PDF · CSV · MD/] -->|npm run ingest| P[Cargadores + fragmentador]
    P --> I

    A -->|respuesta + fuentes citadas| F

    subgraph OCI["Oracle Cloud Infrastructure"]
        N[nginx :80] --> S
    end
```

### Flujo de una consulta

1. El usuario escribe una pregunta en la interfaz web.
2. Express la recibe en `/api/preguntar` junto con el historial de la conversación.
3. El agente arma el prompt y le ofrece al modelo un conjunto de herramientas.
4. **El modelo decide** consultar la base de conocimiento y con qué términos buscarla.
5. El recuperador BM25 devuelve los fragmentos más relevantes con su ubicación exacta
   (`página 3`, `fila 11`, `sección "Cuál es el plazo para radicar"`).
6. Si los fragmentos no alcanzan, el modelo reformula y vuelve a buscar. Hasta 4 ciclos.
7. El modelo redacta la respuesta citando `[1]`, `[2]`, y esas citas se enlazan con las
   tarjetas de fuente del panel de trazabilidad.

El punto clave del diseño: **no es un RAG de un solo paso**. Una pregunta como *"¿qué hago
si me rechazan por RVC063 y además se me venció el plazo?"* necesita dos búsquedas
distintas, y es el modelo el que decide hacerlas.

---

## Tecnologías

| Componente | Elección | Motivo |
|---|---|---|
| Runtime | Node.js 22 | Sin paso de build, arranca en una VM mínima |
| Servidor | Express 4 | API y archivos estáticos en un solo proceso |
| Modelo | Groq · Llama 3.3 70B *(intercambiable)* | Gratuito, sin tarjeta, con soporte de function calling |
| Recuperación | BM25 propio, sin dependencias | Ver *Decisiones técnicas* |
| Lectura de PDF | `pdf-parse` v2 | Extrae texto por página, lo que permite citar la página |
| Lectura de CSV | `csv-parse` | Detecta el delimitador y respeta comillas |
| Frontend | HTML, CSS y JavaScript sin framework | Un archivo por responsabilidad, cero build |
| Despliegue | OCI Compute + nginx + systemd | Todo dentro de Always Free |

El proveedor del modelo se cambia con **una variable de entorno**. Están soportados Groq,
OCI Generative AI, Gemini y OpenAI, porque los cuatro exponen el mismo contrato
`/chat/completions`.

---

## Decisiones técnicas

**Por qué BM25 y no embeddings vectoriales.** La base es normativa y las preguntas reales
usan códigos literales: `RVC063`, `CUPS 890201`, `nota débito`, `CUFE`. En ese escenario la
coincidencia exacta de término supera a la similitud semántica — un embedding puede
acercar "medicamento" y "fármaco", pero también acerca `RVC063` y `RVC055`, que son errores
distintos con acciones distintas. Además BM25 no cuesta por token, no depende de un servicio
externo para indexar, y el índice completo cabe en memoria. La implementación está en
`src/lib/bm25.js` con normalización de tildes y stopwords en español.

**Por qué el agente decide cuándo buscar.** Un RAG clásico busca una vez con la pregunta
cruda. Acá el modelo puede reformular con las siglas correctas cuando el primer intento
falla, y encadenar búsquedas para preguntas de varias partes. El costo es una llamada extra
al modelo; el beneficio es que deja de fallar en el caso más común, que es el usuario
preguntando con palabras distintas a las del documento.

**Por qué la trazabilidad es visible.** Cada respuesta muestra qué buscó el agente y qué
fragmentos usó, con su texto literal y un porcentaje de relevancia. En facturación en salud
una respuesta sin respaldo no sirve: quien la usa tiene que poder abrir el documento y
verificar antes de actuar.

---

## Estructura del proyecto

```
agente-rips/
├── src/
│   ├── server.js                Servidor Express
│   ├── config.js                Configuración desde variables de entorno
│   ├── routes/api.js            Endpoints HTTP
│   ├── services/
│   │   ├── agent.js             Ciclo de razonamiento del agente
│   │   ├── tools.js             Herramientas disponibles y su ejecución
│   │   ├── llm.js               Adaptador de proveedores de modelo
│   │   └── retriever.js         Búsqueda sobre el índice
│   └── lib/
│       ├── loaders.js           Lectura de PDF, CSV, TXT y MD
│       ├── chunker.js           Fragmentación con solapamiento
│       ├── bm25.js              Motor de búsqueda léxica
│       └── store.js             Persistencia del índice
├── scripts/
│   ├── ingest.js                Construye el índice          → npm run ingest
│   └── check.js                 Verifica el sistema          → npm run check
├── public/                      Interfaz web (HTML, CSS, JS)
├── data/
│   ├── docs/                    Base de conocimiento (PDF, CSV, MD)
│   └── indice.json              Índice generado (no se versiona)
├── deploy/
│   ├── OCI.md                   Guía de despliegue paso a paso
│   ├── instalar.sh              Instalación automatizada en Ubuntu
│   ├── agente.service           Unidad de systemd
│   └── nginx.conf               Proxy inverso
├── docs/evidencias/             Capturas del proyecto funcionando
├── Dockerfile
└── docker-compose.yml
```

---

## Instalación local

**Requisitos:** Node.js 20 o superior.

```bash
git clone https://github.com/USUARIO/REPO.git
cd REPO
npm install
```

### Configurar el modelo

```bash
cp .env.example .env
```

Editá `.env` y cargá tu API key. La opción más rápida es Groq, que es gratuita y no pide
tarjeta: sacá la key en <https://console.groq.com/keys>.

```env
LLM_PROVIDER=groq
LLM_MODEL=llama-3.3-70b-versatile
GROQ_API_KEY=gsk_...
```

<details>
<summary>Usar OCI Generative AI, Gemini u OpenAI en lugar de Groq</summary>

```env
# OCI Generative AI
LLM_PROVIDER=oci
LLM_MODEL=cohere.command-r-plus
OCI_GENAI_BASE_URL=https://inference.generativeai.us-chicago-1.oci.oraclecloud.com/20231130/actions/v1
OCI_GENAI_API_KEY=...

# Google Gemini
LLM_PROVIDER=gemini
LLM_MODEL=gemini-2.0-flash
GEMINI_API_KEY=...

# OpenAI o cualquier endpoint compatible
LLM_PROVIDER=openai
LLM_MODEL=gpt-4o-mini
OPENAI_API_KEY=...
```

</details>

### Cargar la base de conocimiento

El repositorio trae tres documentos de ejemplo en `data/docs/`. Para usar los tuyos,
copiá tus archivos `.pdf`, `.csv`, `.txt` o `.md` a esa carpeta y ejecutá:

```bash
npm run ingest
```

```
Indexando 3 documento(s) desde data/docs

  catalogo-errores-validacion.csv              25 fragmentos  6 KB
  manual-interno-rips.pdf                       7 fragmentos  9 KB
  preguntas-frecuentes-facturacion.md          11 fragmentos  4 KB

Índice guardado en data/indice.json
43 fragmentos · 19 mil caracteres indexados
```

### Levantar el servidor

```bash
npm start
```

Abrí <http://localhost:3000>.

### Verificar que todo quedó bien

```bash
npm run check
```

Comprueba el índice, corre cinco consultas de control contra la recuperación y valida que
el proveedor del modelo esté configurado. No consume tokens.

---

## Uso

Escribí la pregunta como se la harías a un compañero. El agente busca, responde y deja las
fuentes en el panel de la derecha. Hacé clic en cualquier cita `[1]` para saltar al
fragmento que la sustenta.

### Ejemplos con los documentos incluidos

**Pregunta:** ¿Qué hago si el archivo devuelve el error RVC063?

> El agente busca `RVC063` en la base, recupera la fila del catálogo de errores y responde
> que se trata de un rechazo del módulo de medicamentos: un producto fue reportado en el
> bloque `medicamentos` sin corresponder a esa categoría, típicamente productos APME e
> insumos. La acción correctiva es reclasificarlo al bloque `otrosServicios`, con un tiempo
> estimado de 30 minutos. Cita la fila exacta del CSV.

**Pregunta:** ¿Cuál es la diferencia entre una devolución y una glosa?

> Responde que una devolución es un rechazo por requisitos formales, el paquete nunca entró
> a auditoría y se corrige y radica de nuevo completo; mientras que una glosa implica que el
> paquete sí entró a auditoría y la entidad objetó un valor, por lo que se responde con
> soportes sin volver a radicar. Cita la sección correspondiente del documento de preguntas
> frecuentes.

**Pregunta:** ¿Cuánto es el tiempo máximo para cerrar una historia clínica?

> Recupera la tabla de flujo del manual en PDF y responde 48 horas tras la atención,
> indicando que el responsable es el profesional asistencial. Cita la página del PDF.

**Pregunta:** ¿Cuál es el salario mínimo de este año?

> Responde que esa información no está en la base de conocimiento. No la inventa ni la
> completa con conocimiento general del modelo.

Ese último caso es tan importante como los otros tres: es la prueba de que el agente está
anclado a los documentos.

---

## API

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/salud` | Estado del servicio, del índice y del modelo |
| `GET` | `/api/documentos` | Inventario de documentos indexados |
| `POST` | `/api/preguntar` | Envía una pregunta al agente |
| `POST` | `/api/reindexar` | Recarga el índice desde disco sin reiniciar |

```bash
curl -X POST http://localhost:3000/api/preguntar \
  -H 'Content-Type: application/json' \
  -d '{"pregunta": "¿Qué significa el error RVC063?"}'
```

<details>
<summary>Estructura de la respuesta</summary>

```json
{
  "respuesta": "El error RVC063 corresponde a... [1]",
  "fuentes": [
    {
      "numero": 1,
      "archivo": "catalogo-errores-validacion.csv",
      "referencia": "fila 11",
      "texto": "codigo: RVC063 | modulo: medicamentos | ...",
      "relevancia": 1.0
    }
  ],
  "traza": [
    { "herramienta": "buscar_base_conocimiento", "argumentos": { "consulta": "RVC063" }, "resultados": 4, "ms": 6 }
  ],
  "uso": { "entrada": 1840, "salida": 210 },
  "pasos": 2,
  "ms": 2140
}
```

</details>

---

## Formatos soportados

| Extensión | Tratamiento | Referencia de la cita |
|---|---|---|
| `.pdf` | Texto extraído página por página | `página 3` |
| `.csv` | Cada fila se convierte en un bloque `columna: valor` | `fila 11` |
| `.md` | Se divide por encabezados | `sección "..."` |
| `.txt` | Se divide por párrafos | `bloque 4` |

Un PDF escaneado como imagen no tiene texto extraíble: hay que pasarle OCR antes de
indexarlo.

---

## Despliegue en Oracle Cloud Infrastructure

La guía completa está en **[deploy/OCI.md](deploy/OCI.md)**: creación de la instancia,
apertura de puertos en la Security List y en el firewall del host, instalación
automatizada, servicio de systemd, proxy inverso con nginx y HTTPS opcional.

Resumen para quien ya tiene la instancia creada:

```bash
ssh -i tu-llave.key ubuntu@TU_IP_PUBLICA
curl -fsSL https://raw.githubusercontent.com/USUARIO/REPO/main/deploy/instalar.sh -o instalar.sh
sudo bash instalar.sh https://github.com/USUARIO/REPO.git
sudo nano /opt/agente-rips/.env    # cargar la API key
sudo systemctl restart agente
```

> El error más común del despliegue es abrir el puerto solo en un lado. OCI tiene dos
> firewalls: la Security List de la VCN **y** las reglas de iptables dentro de la instancia
> Ubuntu. Hay que abrir los dos.

---

## Evidencias

<!-- Guardá tus capturas en docs/evidencias/ y descomentá estas líneas -->

<!--
### Aplicación corriendo en OCI
![Agente respondiendo en producción](docs/evidencias/01-app-en-produccion.png)

### Trazabilidad de una respuesta
![Panel de fuentes con la cita expandida](docs/evidencias/02-trazabilidad.png)

### Instancia de cómputo en la consola de OCI
![Instancia activa](docs/evidencias/03-instancia-oci.png)

### Servicio activo en la instancia
![systemctl status agente](docs/evidencias/04-servicio-systemd.png)
-->

**Capturas a tomar antes de entregar:**

- [ ] La aplicación respondiendo en la IP pública, con la URL visible en la barra del navegador
- [ ] Una respuesta con el panel de trazabilidad y una cita abierta
- [ ] Un caso donde el agente dice que la información no está en la base
- [ ] La instancia en la consola de OCI mostrando el estado *Running*
- [ ] `sudo systemctl status agente` con el servicio activo
- [ ] La salida de `npm run check` con las verificaciones en verde

---

## Limitaciones conocidas

- El índice se reconstruye completo en cada ingesta. Para el volumen de una base documental
  interna sobra; para cientos de miles de páginas haría falta un índice incremental.
- La recuperación es léxica: una pregunta que no comparte ningún término con el documento
  puede fallar. El ciclo de reformulación del agente mitiga esto pero no lo elimina.
- Los PDF escaneados requieren OCR previo.
- El historial de conversación vive en el navegador, no se persiste entre sesiones.

---

## Documentos de ejemplo

Los tres archivos de `data/docs/` describen el proceso de una **IPS ficticia** y existen
solo para que el agente se pueda probar sin exponer datos reales. **No son normativa vigente ni
sustituyen los documentos oficiales.** Reemplazalos por los manuales, resoluciones y
catálogos reales de tu institución antes de usar el agente en operación.

---

## Autor

**Andrés Felipe Escobar Vásquez**
Proyecto del programa Oracle Next Education (ONE) — Track Tech AI Builder.

Licencia MIT. Ver [LICENSE](LICENSE).
