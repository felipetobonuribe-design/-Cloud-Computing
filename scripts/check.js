'use strict';

/**
 * Verificación rápida del sistema sin consumir tokens del modelo.
 *
 * Comprueba que el índice exista, que la recuperación devuelva el documento
 * correcto para un conjunto de preguntas de control, y que el proveedor del
 * modelo esté configurado.
 *
 * Uso: npm run check
 */

const retriever = require('../src/services/retriever');
const llm = require('../src/services/llm');

// Cada caso indica qué archivo debería aparecer en el primer lugar.
const CASOS = [
  { pregunta: 'error RVC063 medicamentos', esperado: 'catalogo-errores-validacion.csv' },
  { pregunta: 'plazo para radicar el paquete', esperado: 'preguntas-frecuentes-facturacion.md' },
  { pregunta: 'diferencia entre glosa y devolucion', esperado: 'preguntas-frecuentes-facturacion.md' },
  { pregunta: 'indicadores del proceso meta oportunidad', esperado: 'manual-interno-rips.pdf' },
  { pregunta: 'bloques del archivo JSON otrosServicios', esperado: 'manual-interno-rips.pdf' }
];

function principal() {
  let fallos = 0;

  console.log('\nBase de conocimiento');
  const estado = retriever.estado();
  if (!estado.listo) {
    console.error(`  FALLA  ${estado.error}`);
    process.exit(1);
  }
  for (const doc of estado.documentos) {
    console.log(`  ${doc.archivo.padEnd(42)} ${String(doc.fragmentos).padStart(4)} fragmentos`);
  }
  console.log(`  Total: ${estado.totalFragmentos} fragmentos indexados`);

  console.log('\nRecuperación');
  for (const caso of CASOS) {
    const resultados = retriever.buscar(caso.pregunta, 3);
    const primero = resultados[0];
    const bien = primero && primero.archivo === caso.esperado;
    if (!bien) fallos += 1;
    const marca = bien ? '  OK  ' : ' FALLA';
    const obtenido = primero ? primero.archivo : 'sin resultados';
    console.log(`${marca}  "${caso.pregunta}"`);
    if (!bien) console.log(`         esperaba ${caso.esperado}, obtuvo ${obtenido}`);
  }

  console.log('\nModelo');
  const modelo = llm.informacionProveedor();
  console.log(`  proveedor: ${modelo.proveedor}`);
  console.log(`  modelo:    ${modelo.modelo}`);
  console.log(`  API key:   ${modelo.configurado ? 'configurada' : 'FALTA (revisá .env)'}`);
  if (!modelo.configurado) fallos += 1;

  console.log(fallos === 0 ? '\nTodo en orden.\n' : `\n${fallos} verificación(es) con problemas.\n`);
  process.exit(fallos === 0 ? 0 : 1);
}

principal();
