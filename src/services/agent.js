'use strict';

/**
 * Núcleo del agente.
 *
 * No es un RAG de un solo paso: el modelo decide cuándo y cuántas veces
 * consultar la base de conocimiento, puede reformular la búsqueda si el primer
 * intento no trae nada útil, y solo responde cuando tiene evidencia o cuando
 * concluye que la base no cubre la pregunta.
 */

const { config } = require('../config');
const llm = require('./llm');
const herramientas = require('./tools');

const INSTRUCCIONES = `Sos un asistente documental especializado en normativa colombiana de salud
(RIPS, facturación electrónica, CUPS, CIE-10 e interoperabilidad). Respondés a personal
administrativo y de facturación de una IPS.

Reglas de trabajo:
1. Antes de responder cualquier pregunta de contenido, consultá la herramienta
   buscar_base_conocimiento. Nunca respondas de memoria.
2. Si la primera búsqueda no devuelve nada útil, reformulá con otros términos o siglas
   y volvé a buscar antes de darte por vencido.
3. Fundamentá cada afirmación en los fragmentos recuperados y citá la fuente con el
   número del fragmento entre corchetes, así: [1], [2]. Cada número debe corresponder al
   fragmento que efectivamente sustenta esa frase.
4. Si la base de conocimiento no contiene la respuesta, decilo de forma explícita en la
   primera línea. No inventes artículos, códigos, plazos ni resoluciones.
5. Si usás buscar_web, aclará que ese dato viene de internet y no de los documentos internos.
6. Respondé en español, en tono claro y directo. Usá listas o tablas cuando la pregunta
   involucre varios códigos, plazos o condiciones. Sé conciso: sin preámbulos ni resúmenes
   de lo que vas a hacer.`;

function extraerArgumentos(llamada) {
  try {
    return JSON.parse(llamada.function.arguments || '{}');
  } catch (error) {
    return {};
  }
}

/**
 * Procesa una pregunta del usuario.
 * @param {string} pregunta
 * @param {Array<{rol:string, contenido:string}>} historial
 */
async function responder(pregunta, historial = []) {
  const recorte = historial.slice(-config.agente.historialMaximo);

  const mensajes = [
    { role: 'system', content: INSTRUCCIONES },
    ...recorte.map((m) => ({
      role: m.rol === 'agente' ? 'assistant' : 'user',
      content: m.contenido
    })),
    { role: 'user', content: pregunta }
  ];

  const fuentesAcumuladas = new Map();
  const traza = [];
  let uso = { entrada: 0, salida: 0 };

  for (let paso = 0; paso < config.agente.maxIteraciones; paso += 1) {
    const { mensaje, uso: consumo } = await llm.completar(mensajes, herramientas.definiciones);

    if (consumo) {
      uso.entrada += consumo.prompt_tokens || 0;
      uso.salida += consumo.completion_tokens || 0;
    }

    const llamadas = mensaje.tool_calls || [];

    if (llamadas.length === 0) {
      return {
        respuesta: mensaje.content || 'No pude generar una respuesta.',
        fuentes: ordenarFuentes(fuentesAcumuladas),
        traza,
        uso,
        pasos: paso + 1
      };
    }

    mensajes.push(mensaje);

    for (const llamada of llamadas) {
      const nombre = llamada.function.name;
      const argumentos = extraerArgumentos(llamada);
      const inicio = Date.now();

      let resultado;
      try {
        resultado = await herramientas.ejecutar(nombre, argumentos);
      } catch (error) {
        resultado = { salida: { error: error.message }, fuentes: [] };
      }

      for (const fuente of resultado.fuentes) {
        if (!fuentesAcumuladas.has(fuente.id)) {
          fuentesAcumuladas.set(fuente.id, fuente);
        }
      }

      traza.push({
        herramienta: nombre,
        argumentos,
        resultados: resultado.fuentes.length || (resultado.salida.resultados || []).length || 0,
        ms: Date.now() - inicio
      });

      mensajes.push({
        role: 'tool',
        tool_call_id: llamada.id,
        name: nombre,
        content: JSON.stringify(numerarFragmentos(resultado.salida, fuentesAcumuladas))
      });
    }
  }

  return {
    respuesta:
      'Consulté la base de conocimiento varias veces pero no logré cerrar una respuesta confiable. ' +
      'Probá reformulando la pregunta con términos más específicos.',
    fuentes: ordenarFuentes(fuentesAcumuladas),
    traza,
    uso,
    pasos: config.agente.maxIteraciones
  };
}

/**
 * Reemplaza el id interno de cada fragmento por el número de cita estable que
 * verá el usuario, para que las referencias [1], [2] del modelo coincidan con
 * las tarjetas de fuente del frontend.
 */
function numerarFragmentos(salida, acumuladas) {
  if (!salida || !Array.isArray(salida.fragmentos)) return salida;
  const orden = Array.from(acumuladas.keys());
  return {
    ...salida,
    fragmentos: salida.fragmentos.map((f) => ({
      cita: orden.indexOf(f.id) + 1,
      ...f
    }))
  };
}

function ordenarFuentes(mapa) {
  return Array.from(mapa.values()).map((fuente, indice) => ({
    ...fuente,
    numero: indice + 1
  }));
}

module.exports = { responder, INSTRUCCIONES };
