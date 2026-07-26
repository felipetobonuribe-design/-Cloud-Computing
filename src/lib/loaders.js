'use strict';

/**
 * Cargadores de documentos.
 * Cada cargador devuelve una lista de "secciones": bloques de texto plano con
 * una referencia (página o fila) que después se usa para citar la fuente.
 */

const fs = require('fs');
const path = require('path');
const { parse: parseCsv } = require('csv-parse/sync');

const EXTENSIONES_SOPORTADAS = ['.pdf', '.csv', '.txt', '.md'];

function limpiarTexto(texto) {
  return String(texto || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function cargarPdf(rutaArchivo) {
  const { PDFParse } = require('pdf-parse');
  const parser = new PDFParse({ data: fs.readFileSync(rutaArchivo) });
  try {
    const resultado = await parser.getText();
    const paginas = Array.isArray(resultado.pages) ? resultado.pages : [];
    return paginas
      .map((pagina) => ({
        referencia: `página ${pagina.num}`,
        texto: limpiarTexto(pagina.text)
      }))
      .filter((s) => s.texto.length > 0);
  } finally {
    await parser.destroy();
  }
}

function cargarCsv(rutaArchivo) {
  const bruto = fs.readFileSync(rutaArchivo, 'utf8').replace(/^\uFEFF/, '');
  const delimitador = detectarDelimitador(bruto);

  const filas = parseCsv(bruto, {
    columns: true,
    delimiter: delimitador,
    skip_empty_lines: true,
    relax_column_count: true,
    trim: true
  });

  if (filas.length === 0) return [];

  const columnas = Object.keys(filas[0]);

  // Cada fila se convierte en un bloque legible "columna: valor" para que el
  // modelo pueda leerla sin interpretar tablas crudas.
  return filas.map((fila, indice) => {
    const cuerpo = columnas
      .filter((col) => String(fila[col] || '').trim() !== '')
      .map((col) => `${col}: ${fila[col]}`)
      .join(' | ');
    return {
      referencia: `fila ${indice + 2}`,
      texto: limpiarTexto(cuerpo)
    };
  });
}

function detectarDelimitador(muestra) {
  const primeraLinea = muestra.split('\n')[0] || '';
  const candidatos = [';', ',', '\t', '|'];
  let mejor = ',';
  let maximo = 0;
  for (const c of candidatos) {
    const n = primeraLinea.split(c).length - 1;
    if (n > maximo) {
      maximo = n;
      mejor = c;
    }
  }
  return mejor;
}

function cargarTextoPlano(rutaArchivo) {
  const bruto = fs.readFileSync(rutaArchivo, 'utf8').replace(/^\uFEFF/, '');
  // Se divide por encabezados Markdown para conservar la estructura del documento.
  const bloques = bruto.split(/\n(?=#{1,4}\s)/g);
  return bloques
    .map((bloque, indice) => {
      const encabezado = (bloque.match(/^#{1,4}\s+(.+)/) || [])[1];
      return {
        referencia: encabezado ? `sección "${encabezado.trim()}"` : `bloque ${indice + 1}`,
        texto: limpiarTexto(bloque)
      };
    })
    .filter((s) => s.texto.length > 0);
}

/**
 * Carga un archivo de la base de conocimiento y devuelve sus secciones.
 */
async function cargarDocumento(rutaArchivo) {
  const extension = path.extname(rutaArchivo).toLowerCase();
  switch (extension) {
    case '.pdf':
      return cargarPdf(rutaArchivo);
    case '.csv':
      return cargarCsv(rutaArchivo);
    case '.txt':
    case '.md':
      return cargarTextoPlano(rutaArchivo);
    default:
      throw new Error(`Extensión no soportada: ${extension}`);
  }
}

function listarDocumentos(directorio) {
  if (!fs.existsSync(directorio)) return [];
  return fs
    .readdirSync(directorio)
    .filter((nombre) => EXTENSIONES_SOPORTADAS.includes(path.extname(nombre).toLowerCase()))
    .map((nombre) => path.join(directorio, nombre));
}

module.exports = {
  cargarDocumento,
  listarDocumentos,
  limpiarTexto,
  EXTENSIONES_SOPORTADAS
};
