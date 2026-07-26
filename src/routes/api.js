'use strict';

const express = require('express');
const agente = require('../services/agent');
const retriever = require('../services/retriever');
const llm = require('../services/llm');

const router = express.Router();

const LIMITE_PREGUNTA = 2000;

router.get('/salud', (req, res) => {
  const base = retriever.estado();
  res.json({
    estado: base.listo ? 'ok' : 'sin_indice',
    modelo: llm.informacionProveedor(),
    baseConocimiento: base,
    tiempoActivo: Math.round(process.uptime())
  });
});

router.get('/documentos', (req, res) => {
  const base = retriever.estado();
  if (!base.listo) {
    return res.status(503).json({
      error: 'La base de conocimiento no está indexada. Ejecutá "npm run ingest".'
    });
  }
  res.json({ documentos: base.documentos, totalFragmentos: base.totalFragmentos });
});

router.post('/preguntar', async (req, res) => {
  const { pregunta, historial } = req.body || {};

  if (typeof pregunta !== 'string' || pregunta.trim().length === 0) {
    return res.status(400).json({ error: 'Escribí una pregunta para consultar la base.' });
  }
  if (pregunta.length > LIMITE_PREGUNTA) {
    return res.status(400).json({
      error: `La pregunta supera los ${LIMITE_PREGUNTA} caracteres. Acortala e intentá de nuevo.`
    });
  }

  const inicio = Date.now();
  try {
    const resultado = await agente.responder(
      pregunta.trim(),
      Array.isArray(historial) ? historial : []
    );
    res.json({ ...resultado, ms: Date.now() - inicio });
  } catch (error) {
    console.error('[preguntar]', error.message);
    res.status(502).json({ error: error.message });
  }
});

router.post('/reindexar', (req, res) => {
  try {
    const info = retriever.recargar();
    res.json({ recargado: true, ...info });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
