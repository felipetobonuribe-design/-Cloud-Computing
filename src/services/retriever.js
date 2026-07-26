'use strict';

const { config } = require('../config');
const { IndiceBM25 } = require('../lib/bm25');
const { cargarIndice } = require('../lib/store');

let indice = null;
let metadatos = null;

function cargar() {
  const datos = cargarIndice(config.rutas.indice);
  if (!datos) {
    throw new Error(
      'No existe el índice de la base de conocimiento. Ejecutá "npm run ingest" antes de iniciar el servidor.'
    );
  }
  indice = IndiceBM25.desde(datos);
  metadatos = {
    generadoEn: datos.generadoEn,
    documentos: datos.resumenDocumentos || [],
    totalFragmentos: (datos.documentos || []).length
  };
  return metadatos;
}

function asegurarCargado() {
  if (!indice) cargar();
  return indice;
}

/**
 * Busca en la base de conocimiento y devuelve los fragmentos más relevantes.
 * @param {string} consulta
 * @param {number} topK
 */
function buscar(consulta, topK = config.recuperacion.topK) {
  const idx = asegurarCargado();
  const resultados = idx.buscar(consulta, topK);
  const maximo = resultados.length > 0 ? resultados[0].puntaje : 0;

  return resultados
    .filter((r) => r.puntaje >= config.recuperacion.puntajeMinimo)
    .map((r, posicion) => ({
      numero: posicion + 1,
      id: r.documento.id,
      archivo: r.documento.archivo,
      referencia: r.documento.referencia,
      texto: r.documento.texto,
      puntaje: Number(r.puntaje.toFixed(3)),
      relevancia: maximo > 0 ? Number((r.puntaje / maximo).toFixed(3)) : 0
    }));
}

function estado() {
  if (!metadatos) {
    try {
      cargar();
    } catch (error) {
      return { listo: false, error: error.message };
    }
  }
  return { listo: true, ...metadatos };
}

function recargar() {
  indice = null;
  metadatos = null;
  return cargar();
}

module.exports = { buscar, estado, recargar, cargar };
