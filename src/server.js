'use strict';

const express = require('express');
const path = require('path');

const { config } = require('./config');
const api = require('./routes/api');
const retriever = require('./services/retriever');
const llm = require('./services/llm');

const app = express();

app.use(express.json({ limit: '256kb' }));
app.use(express.static(config.rutas.publico, { maxAge: '1h' }));
app.use('/api', api);

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada.' });
});

app.use((error, req, res, next) => {
  console.error('[error]', error.message);
  res.status(500).json({ error: 'Error interno del servidor.' });
});

function iniciar() {
  const estadoBase = retriever.estado();
  const estadoModelo = llm.informacionProveedor();

  if (!estadoBase.listo) {
    console.warn('[aviso] Base de conocimiento sin indexar. Ejecutá: npm run ingest');
  } else {
    console.log(
      `[base] ${estadoBase.documentos.length} documentos, ${estadoBase.totalFragmentos} fragmentos indexados`
    );
  }

  if (!estadoModelo.configurado) {
    console.warn(
      `[aviso] Falta la API key de "${estadoModelo.proveedor}". Configurá el archivo .env.`
    );
  } else {
    console.log(`[modelo] ${estadoModelo.proveedor} · ${estadoModelo.modelo}`);
  }

  app.listen(config.puerto, '0.0.0.0', () => {
    console.log(`[servidor] escuchando en http://0.0.0.0:${config.puerto}`);
  });
}

if (require.main === module) {
  iniciar();
}

module.exports = { app, iniciar };
