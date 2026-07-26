'use strict';

/**
 * Divide texto largo en fragmentos con solapamiento, respetando límites de
 * párrafo y de oración siempre que sea posible.
 */

function dividirEnFragmentos(texto, tamano, solapamiento) {
  const limpio = String(texto || '').trim();
  if (limpio.length === 0) return [];
  if (limpio.length <= tamano) return [limpio];

  const parrafos = limpio.split(/\n{2,}/);
  const fragmentos = [];
  let actual = '';

  const empujar = () => {
    const t = actual.trim();
    if (t.length > 0) fragmentos.push(t);
    actual = '';
  };

  for (const parrafo of parrafos) {
    if (parrafo.length > tamano) {
      empujar();
      for (const trozo of partirPorOraciones(parrafo, tamano)) {
        fragmentos.push(trozo);
      }
      continue;
    }
    if ((actual + '\n\n' + parrafo).length > tamano) {
      empujar();
    }
    actual = actual.length === 0 ? parrafo : `${actual}\n\n${parrafo}`;
  }
  empujar();

  return aplicarSolapamiento(fragmentos, solapamiento);
}

function partirPorOraciones(parrafo, tamano) {
  const oraciones = parrafo.match(/[^.!?\n]+[.!?]*\s*/g) || [parrafo];
  const salida = [];
  let actual = '';
  for (const oracion of oraciones) {
    if (oracion.length > tamano) {
      if (actual.trim()) salida.push(actual.trim());
      actual = '';
      for (let i = 0; i < oracion.length; i += tamano) {
        salida.push(oracion.slice(i, i + tamano).trim());
      }
      continue;
    }
    if ((actual + oracion).length > tamano) {
      if (actual.trim()) salida.push(actual.trim());
      actual = '';
    }
    actual += oracion;
  }
  if (actual.trim()) salida.push(actual.trim());
  return salida.filter(Boolean);
}

function aplicarSolapamiento(fragmentos, solapamiento) {
  if (!solapamiento || solapamiento <= 0 || fragmentos.length < 2) return fragmentos;
  return fragmentos.map((fragmento, indice) => {
    if (indice === 0) return fragmento;
    const anterior = fragmentos[indice - 1];
    const cola = anterior.slice(Math.max(0, anterior.length - solapamiento));
    return `${cola.trim()} ${fragmento}`.trim();
  });
}

module.exports = { dividirEnFragmentos };
