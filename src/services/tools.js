'use strict';

/**
 * Herramientas disponibles para el agente.
 *
 * Cada herramienta declara su esquema (formato function calling de OpenAI) y
 * su implementación. El agente decide cuáles usar y en qué orden; acá solo se
 * definen las capacidades.
 */

const { config } = require('../config');
const retriever = require('./retriever');

const definiciones = [
  {
    type: 'function',
    function: {
      name: 'buscar_base_conocimiento',
      description:
        'Busca fragmentos relevantes en la base de conocimiento interna (documentos PDF y CSV cargados). ' +
        'Es la fuente principal y debe consultarse siempre antes de responder. ' +
        'Se puede llamar varias veces con consultas distintas para cubrir preguntas de varias partes.',
      parameters: {
        type: 'object',
        properties: {
          consulta: {
            type: 'string',
            description:
              'Términos de búsqueda. Funciona mejor con palabras clave y códigos literales que con preguntas completas.'
          },
          top_k: {
            type: 'integer',
            description: 'Cantidad de fragmentos a devolver. Entre 3 y 10.'
          }
        },
        required: ['consulta']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'listar_documentos',
      description:
        'Devuelve el inventario de documentos indexados con su tipo y cantidad de fragmentos. ' +
        'Sirve para responder qué información tiene disponible el agente.',
      parameters: { type: 'object', properties: {} }
    }
  }
];

if (config.busquedaWeb.apiKey) {
  definiciones.push({
    type: 'function',
    function: {
      name: 'buscar_web',
      description:
        'Busca información pública en internet. Usar únicamente como respaldo cuando la base de ' +
        'conocimiento no contiene la respuesta, y advertir en la respuesta que el dato proviene de la web.',
      parameters: {
        type: 'object',
        properties: {
          consulta: { type: 'string', description: 'Consulta de búsqueda.' }
        },
        required: ['consulta']
      }
    }
  });
}

async function buscarWeb(consulta) {
  const respuesta = await fetch(config.busquedaWeb.baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.busquedaWeb.apiKey}`
    },
    body: JSON.stringify({
      query: consulta,
      max_results: config.busquedaWeb.maxResultados,
      search_depth: 'basic'
    })
  });

  if (!respuesta.ok) {
    return { error: `La búsqueda web devolvió ${respuesta.status}.`, resultados: [] };
  }

  const datos = await respuesta.json();
  return {
    resultados: (datos.results || []).map((r) => ({
      titulo: r.title,
      url: r.url,
      extracto: String(r.content || '').slice(0, 600)
    }))
  };
}

/**
 * Ejecuta una herramienta por nombre.
 * @returns {{salida: object, fuentes: Array}}
 */
async function ejecutar(nombre, argumentos = {}) {
  switch (nombre) {
    case 'buscar_base_conocimiento': {
      const topK = Math.min(Math.max(parseInt(argumentos.top_k, 10) || config.recuperacion.topK, 3), 10);
      const fragmentos = retriever.buscar(String(argumentos.consulta || ''), topK);
      return {
        salida: {
          encontrados: fragmentos.length,
          fragmentos: fragmentos.map((f) => ({
            id: f.id,
            documento: f.archivo,
            ubicacion: f.referencia,
            relevancia: f.relevancia,
            contenido: f.texto
          }))
        },
        fuentes: fragmentos
      };
    }

    case 'listar_documentos': {
      const info = retriever.estado();
      return {
        salida: {
          documentos: info.documentos || [],
          total_fragmentos: info.totalFragmentos || 0,
          indexado_en: info.generadoEn || null
        },
        fuentes: []
      };
    }

    case 'buscar_web': {
      const resultado = await buscarWeb(String(argumentos.consulta || ''));
      return { salida: resultado, fuentes: [] };
    }

    default:
      return { salida: { error: `Herramienta desconocida: ${nombre}` }, fuentes: [] };
  }
}

module.exports = { definiciones, ejecutar };
