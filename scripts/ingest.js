'use strict';

/**
 * Construye el índice de la base de conocimiento.
 *
 * Lee todos los archivos soportados de data/docs, los divide en fragmentos con
 * solapamiento y guarda un índice JSON en data/indice.json.
 *
 * Uso: npm run ingest
 */

const fs = require('fs');
const path = require('path');

const { config } = require('../src/config');
const { cargarDocumento, listarDocumentos } = require('../src/lib/loaders');
const { dividirEnFragmentos } = require('../src/lib/chunker');
const { guardarIndice } = require('../src/lib/store');

function crearId(archivo, indice) {
  const base = path.basename(archivo, path.extname(archivo)).slice(0, 40);
  return `${base.replace(/[^\w-]+/g, '_')}#${String(indice).padStart(4, '0')}`;
}

async function principal() {
  const directorio = config.rutas.documentos;
  const archivos = listarDocumentos(directorio);

  if (archivos.length === 0) {
    console.error(`No hay documentos en ${directorio}.`);
    console.error('Colocá archivos .pdf, .csv, .txt o .md y volvé a ejecutar "npm run ingest".');
    process.exit(1);
  }

  console.log(`Indexando ${archivos.length} documento(s) desde ${directorio}\n`);

  const fragmentos = [];
  const resumenDocumentos = [];

  for (const archivo of archivos) {
    const nombre = path.basename(archivo);
    const extension = path.extname(archivo).toLowerCase().replace('.', '');
    let secciones;

    try {
      secciones = await cargarDocumento(archivo);
    } catch (error) {
      console.error(`  ${nombre}: no se pudo leer (${error.message})`);
      continue;
    }

    let contador = 0;
    for (const seccion of secciones) {
      const trozos = dividirEnFragmentos(
        seccion.texto,
        config.recuperacion.tamanoFragmento,
        config.recuperacion.solapamiento
      );
      for (const trozo of trozos) {
        fragmentos.push({
          id: crearId(nombre, fragmentos.length),
          archivo: nombre,
          tipo: extension,
          referencia: seccion.referencia,
          texto: trozo
        });
        contador += 1;
      }
    }

    const tamanoKb = Math.round(fs.statSync(archivo).size / 1024);
    resumenDocumentos.push({
      archivo: nombre,
      tipo: extension,
      fragmentos: contador,
      kb: tamanoKb
    });

    console.log(`  ${nombre.padEnd(42)} ${String(contador).padStart(4)} fragmentos  ${tamanoKb} KB`);
  }

  if (fragmentos.length === 0) {
    console.error('\nNo se generó ningún fragmento. Revisá que los documentos tengan texto extraíble.');
    console.error('Los PDF escaneados como imagen necesitan OCR previo.');
    process.exit(1);
  }

  guardarIndice(config.rutas.indice, {
    version: 1,
    generadoEn: new Date().toISOString(),
    parametros: {
      tamanoFragmento: config.recuperacion.tamanoFragmento,
      solapamiento: config.recuperacion.solapamiento
    },
    resumenDocumentos,
    documentos: fragmentos
  });

  const caracteres = fragmentos.reduce((suma, f) => suma + f.texto.length, 0);
  console.log(`\nÍndice guardado en ${config.rutas.indice}`);
  console.log(
    `${fragmentos.length} fragmentos · ${Math.round(caracteres / 1000)} mil caracteres indexados`
  );
}

principal().catch((error) => {
  console.error('Falló la indexación:', error.message);
  process.exit(1);
});
