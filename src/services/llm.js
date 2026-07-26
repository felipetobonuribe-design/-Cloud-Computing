'use strict';

/**
 * Adaptador único para modelos de lenguaje.
 *
 * Groq, OCI Generative AI, Gemini y OpenAI exponen todos un endpoint
 * /chat/completions con el mismo contrato, así que cambiar de proveedor es
 * cambiar una variable de entorno: no hay lógica del agente acoplada al modelo.
 */

const { config, proveedorActivo } = require('../config');

const TIEMPO_MAXIMO_MS = 60000;

function encabezados(proveedor) {
  const base = { 'Content-Type': 'application/json' };
  if (proveedor.apiKey) base.Authorization = `Bearer ${proveedor.apiKey}`;
  return base;
}

function validarProveedor(proveedor) {
  if (!proveedor.baseUrl) {
    throw new Error(
      `Falta la URL base del proveedor "${proveedor.nombre}". Revisá tu archivo .env.`
    );
  }
  if (!proveedor.apiKey) {
    throw new Error(
      `Falta la API key del proveedor "${proveedor.nombre}". Revisá tu archivo .env.`
    );
  }
}

/**
 * Envía una conversación al modelo. Soporta function calling.
 * @param {Array} mensajes
 * @param {Array} herramientas definición de tools en formato OpenAI
 */
async function completar(mensajes, herramientas = null) {
  const proveedor = proveedorActivo();
  validarProveedor(proveedor);

  const cuerpo = {
    model: config.llm.modelo,
    messages: mensajes,
    temperature: config.llm.temperatura,
    max_tokens: config.llm.maxTokens
  };

  if (herramientas && herramientas.length > 0) {
    cuerpo.tools = herramientas;
    cuerpo.tool_choice = 'auto';
  }

  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), TIEMPO_MAXIMO_MS);

  let respuesta;
  try {
    respuesta = await fetch(`${proveedor.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: encabezados(proveedor),
      body: JSON.stringify(cuerpo),
      signal: controlador.signal
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('El modelo no respondió dentro del tiempo límite. Intentá de nuevo.');
    }
    throw new Error(`No se pudo contactar al proveedor del modelo: ${error.message}`);
  } finally {
    clearTimeout(temporizador);
  }

  if (!respuesta.ok) {
    const detalle = await respuesta.text();
    throw new Error(
      `El proveedor "${proveedor.nombre}" devolvió ${respuesta.status}: ${detalle.slice(0, 400)}`
    );
  }

  const datos = await respuesta.json();
  const eleccion = datos.choices && datos.choices[0];
  if (!eleccion) {
    throw new Error('El modelo devolvió una respuesta vacía.');
  }

  return {
    mensaje: eleccion.message,
    razonParada: eleccion.finish_reason,
    uso: datos.usage || null
  };
}

function informacionProveedor() {
  const proveedor = proveedorActivo();
  return {
    proveedor: proveedor.nombre,
    modelo: config.llm.modelo,
    configurado: Boolean(proveedor.apiKey && proveedor.baseUrl)
  };
}

module.exports = { completar, informacionProveedor };
