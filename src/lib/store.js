'use strict';

const fs = require('fs');
const path = require('path');

function guardarIndice(rutaArchivo, datos) {
  const directorio = path.dirname(rutaArchivo);
  fs.mkdirSync(directorio, { recursive: true });
  fs.writeFileSync(rutaArchivo, JSON.stringify(datos, null, 2), 'utf8');
}

function cargarIndice(rutaArchivo) {
  if (!fs.existsSync(rutaArchivo)) return null;
  try {
    return JSON.parse(fs.readFileSync(rutaArchivo, 'utf8'));
  } catch (error) {
    throw new Error(
      `El índice en ${rutaArchivo} está corrupto. Ejecutá "npm run ingest" para regenerarlo.`
    );
  }
}

module.exports = { guardarIndice, cargarIndice };
