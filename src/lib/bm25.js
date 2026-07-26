'use strict';

/**
 * Búsqueda léxica BM25 implementada sin dependencias externas.
 *
 * Se eligió BM25 en lugar de embeddings vectoriales porque la base de
 * conocimiento es normativa: las preguntas reales usan códigos y siglas
 * literales (RVC063, CUPS 890201, RIPS, nota débito) donde la coincidencia
 * exacta de término supera a la similitud semántica, no requiere llamadas
 * externas ni costo por token, y el índice completo cabe en memoria.
 */

const K1 = 1.5;
const B = 0.75;

const VACIAS = new Set(
  ('a al algo algunas algunos ante antes como con contra cual cuando de del desde donde dos el ella ' +
    'ellas ellos en entre era erais eran eres es esa esas ese eso esos esta estaba estado estan estar ' +
    'estas este esto estos fue fueron ha habia han hasta hay la las le les lo los mas me mi mientras muy ' +
    'no nos o otra otras otro otros para pero poco por porque que quien se sea segun ser si sin sobre son ' +
    'su sus tambien tanto te tiene tienen todo todos tras un una uno unos y ya')
    .split(' ')
);

function normalizar(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function tokenizar(texto) {
  return normalizar(texto)
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .split(' ')
    .filter((t) => t.length > 1 && !VACIAS.has(t));
}

class IndiceBM25 {
  constructor(documentos = []) {
    this.documentos = [];
    this.frecuencias = [];
    this.longitudes = [];
    this.df = new Map();
    this.longitudPromedio = 0;
    if (documentos.length > 0) this.construir(documentos);
  }

  /**
   * @param {Array<{id:string, texto:string}>} documentos
   */
  construir(documentos) {
    this.documentos = documentos;
    this.frecuencias = [];
    this.longitudes = [];
    this.df = new Map();

    for (const doc of documentos) {
      const tokens = tokenizar(doc.texto);
      const tf = new Map();
      for (const token of tokens) {
        tf.set(token, (tf.get(token) || 0) + 1);
      }
      for (const token of tf.keys()) {
        this.df.set(token, (this.df.get(token) || 0) + 1);
      }
      this.frecuencias.push(tf);
      this.longitudes.push(tokens.length);
    }

    const total = this.longitudes.reduce((a, b) => a + b, 0);
    this.longitudPromedio = this.longitudes.length > 0 ? total / this.longitudes.length : 0;
  }

  idf(token) {
    const n = this.documentos.length;
    const df = this.df.get(token) || 0;
    return Math.log(1 + (n - df + 0.5) / (df + 0.5));
  }

  buscar(consulta, topK = 6) {
    const tokens = tokenizar(consulta);
    if (tokens.length === 0 || this.documentos.length === 0) return [];

    const puntajes = new Array(this.documentos.length).fill(0);

    for (const token of tokens) {
      if (!this.df.has(token)) continue;
      const idf = this.idf(token);
      for (let i = 0; i < this.documentos.length; i += 1) {
        const f = this.frecuencias[i].get(token);
        if (!f) continue;
        const norma = 1 - B + (B * this.longitudes[i]) / (this.longitudPromedio || 1);
        puntajes[i] += (idf * (f * (K1 + 1))) / (f + K1 * norma);
      }
    }

    return puntajes
      .map((puntaje, indice) => ({ puntaje, documento: this.documentos[indice] }))
      .filter((r) => r.puntaje > 0)
      .sort((a, b) => b.puntaje - a.puntaje)
      .slice(0, topK);
  }

  /** Serializa solo lo necesario: el índice se reconstruye al cargar. */
  serializar() {
    return { documentos: this.documentos };
  }

  static desde(datos) {
    return new IndiceBM25(datos.documentos || []);
  }
}

module.exports = { IndiceBM25, tokenizar, normalizar };
