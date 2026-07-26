'use strict';

require('dotenv').config();

const path = require('path');

const raiz = path.resolve(__dirname, '..');

const config = {
  puerto: parseInt(process.env.PORT || '3000', 10),
  entorno: process.env.NODE_ENV || 'development',

  rutas: {
    raiz,
    documentos: process.env.DOCS_DIR || path.join(raiz, 'data', 'docs'),
    indice: process.env.INDEX_PATH || path.join(raiz, 'data', 'indice.json'),
    publico: path.join(raiz, 'public')
  },

  // Proveedor del modelo de lenguaje: groq | oci | gemini | openai
  llm: {
    proveedor: (process.env.LLM_PROVIDER || 'groq').toLowerCase(),
    modelo: process.env.LLM_MODEL || 'llama-3.3-70b-versatile',
    temperatura: parseFloat(process.env.LLM_TEMPERATURE || '0.2'),
    maxTokens: parseInt(process.env.LLM_MAX_TOKENS || '1200', 10),
    groq: {
      apiKey: process.env.GROQ_API_KEY || '',
      baseUrl: process.env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1'
    },
    gemini: {
      apiKey: process.env.GEMINI_API_KEY || '',
      baseUrl:
        process.env.GEMINI_BASE_URL ||
        'https://generativelanguage.googleapis.com/v1beta/openai'
    },
    openai: {
      apiKey: process.env.OPENAI_API_KEY || '',
      baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1'
    },
    oci: {
      // OCI Generative AI expone un endpoint compatible con OpenAI en /v1
      apiKey: process.env.OCI_GENAI_API_KEY || '',
      baseUrl: process.env.OCI_GENAI_BASE_URL || '',
      compartmentId: process.env.OCI_COMPARTMENT_ID || ''
    }
  },

  recuperacion: {
    // Cuántos fragmentos se entregan al modelo como contexto
    topK: parseInt(process.env.RETRIEVAL_TOP_K || '6', 10),
    // Tamaño de fragmento en caracteres y solapamiento entre fragmentos
    tamanoFragmento: parseInt(process.env.CHUNK_SIZE || '1100', 10),
    solapamiento: parseInt(process.env.CHUNK_OVERLAP || '180', 10),
    // Puntaje mínimo BM25 para considerar un fragmento relevante
    puntajeMinimo: parseFloat(process.env.MIN_SCORE || '0.8')
  },

  agente: {
    // Máximo de ciclos de razonamiento/herramientas por pregunta
    maxIteraciones: parseInt(process.env.AGENT_MAX_STEPS || '4', 10),
    historialMaximo: parseInt(process.env.AGENT_MAX_HISTORY || '8', 10)
  },

  // Búsqueda web opcional: si no hay API key, el agente trabaja solo con la
  // base de conocimiento local y lo indica en su respuesta.
  busquedaWeb: {
    apiKey: process.env.TAVILY_API_KEY || '',
    baseUrl: 'https://api.tavily.com/search',
    maxResultados: parseInt(process.env.WEB_MAX_RESULTS || '3', 10)
  }
};

function proveedorActivo() {
  const p = config.llm.proveedor;
  const conf = config.llm[p];
  if (!conf) {
    throw new Error(
      `LLM_PROVIDER "${p}" no reconocido. Valores válidos: groq, oci, gemini, openai.`
    );
  }
  return { nombre: p, ...conf };
}

module.exports = { config, proveedorActivo };
