'use strict';

const hilo = document.getElementById('hilo');
const formulario = document.getElementById('formulario');
const campo = document.getElementById('pregunta');
const boton = document.getElementById('enviar');
const bienvenida = document.getElementById('bienvenida');
const sugerencias = document.getElementById('sugerencias');
const railContenido = document.getElementById('rail-contenido');
const railVacio = document.getElementById('rail-vacio');

const historial = [];
let ocupado = false;

const PREGUNTAS_SUGERIDAS = [
  '¿Qué hago si el archivo devuelve el error RVC063?',
  '¿Cuál es el plazo para radicar y qué pasa si se vence?',
  '¿Cuál es la diferencia entre una devolución y una glosa?',
  '¿Qué documentos tenés cargados en la base?'
];

/* ---------- Estado del servicio ---------- */

async function cargarEstado() {
  const base = document.getElementById('estado-base');
  const modelo = document.getElementById('estado-modelo');
  try {
    const respuesta = await fetch('/api/salud');
    const datos = await respuesta.json();

    if (datos.baseConocimiento && datos.baseConocimiento.listo) {
      const n = datos.baseConocimiento.documentos.length;
      const f = datos.baseConocimiento.totalFragmentos;
      base.textContent = `${n} documento${n === 1 ? '' : 's'} · ${f} fragmentos`;
    } else {
      base.textContent = 'sin indexar';
    }

    modelo.textContent = datos.modelo.configurado
      ? datos.modelo.modelo
      : `${datos.modelo.proveedor} sin API key`;
  } catch (error) {
    base.textContent = 'sin conexión';
    modelo.textContent = '—';
  }
}

/* ---------- Render de mensajes ---------- */

function crearMensaje(rol, clase) {
  const contenedor = document.createElement('article');
  contenedor.className = `mensaje mensaje--${clase}`;

  const etiqueta = document.createElement('p');
  etiqueta.className = 'mensaje__rol';
  etiqueta.textContent = rol;

  const cuerpo = document.createElement('div');
  cuerpo.className = 'mensaje__cuerpo';

  contenedor.append(etiqueta, cuerpo);
  hilo.append(contenedor);
  hilo.scrollTop = hilo.scrollHeight;
  return { contenedor, cuerpo };
}

function escapar(texto) {
  const div = document.createElement('div');
  div.textContent = texto;
  return div.innerHTML;
}

/**
 * Convierte el markdown básico que devuelve el modelo en HTML seguro y
 * transforma las referencias [1] en botones que abren la fuente.
 */
function formatear(texto) {
  let html = escapar(texto);

  html = html
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[(\d{1,2})\]/g, '<button class="cita" data-cita="$1">$1</button>');

  const lineas = html.split('\n');
  const salida = [];
  let enLista = null;

  const cerrarLista = () => {
    if (enLista) {
      salida.push(`</${enLista}>`);
      enLista = null;
    }
  };

  for (const linea of lineas) {
    const bruta = linea.trim();
    if (bruta === '') {
      cerrarLista();
      continue;
    }
    const vinieta = bruta.match(/^[-*•]\s+(.*)$/);
    const numerada = bruta.match(/^\d+[.)]\s+(.*)$/);

    if (vinieta) {
      if (enLista !== 'ul') {
        cerrarLista();
        salida.push('<ul>');
        enLista = 'ul';
      }
      salida.push(`<li>${vinieta[1]}</li>`);
    } else if (numerada) {
      if (enLista !== 'ol') {
        cerrarLista();
        salida.push('<ol>');
        enLista = 'ol';
      }
      salida.push(`<li>${numerada[1]}</li>`);
    } else {
      cerrarLista();
      salida.push(`<p>${bruta}</p>`);
    }
  }
  cerrarLista();
  return salida.join('');
}

function renderPasos(traza) {
  if (!traza || traza.length === 0) return '';
  const chips = traza
    .map((paso) => {
      const detalle =
        paso.herramienta === 'buscar_base_conocimiento'
          ? `buscar "${paso.argumentos.consulta || ''}" · ${paso.resultados} fragmentos`
          : paso.herramienta.replace(/_/g, ' ');
      return `<span class="paso">${escapar(detalle)}</span>`;
    })
    .join('<span class="paso__flecha">→</span>');
  return `<div class="pasos">${chips}</div>`;
}

/* ---------- Rail de trazabilidad ---------- */

function renderFuentes(fuentes) {
  railContenido.innerHTML = '';
  if (!fuentes || fuentes.length === 0) {
    railVacio.hidden = false;
    railVacio.textContent =
      'Esta respuesta no se apoyó en ningún fragmento de la base de conocimiento.';
    return;
  }

  railVacio.hidden = true;

  for (const fuente of fuentes) {
    const tarjeta = document.createElement('div');
    tarjeta.className = 'fuente';
    tarjeta.id = `fuente-${fuente.numero}`;

    const porcentaje = Math.round((fuente.relevancia || 0) * 100);

    tarjeta.innerHTML = `
      <div class="fuente__encabezado">
        <span class="fuente__numero">[${fuente.numero}]</span>
        <span class="fuente__archivo">${escapar(fuente.archivo)}</span>
      </div>
      <p class="fuente__ubicacion">${escapar(fuente.referencia)} · relevancia ${porcentaje}%</p>
      <div class="medidor"><div class="medidor__barra" style="width:${porcentaje}%"></div></div>
      <div class="fuente__texto">${escapar(fuente.texto)}</div>
      <button class="fuente__mas" type="button">Ver fragmento completo</button>
    `;

    const texto = tarjeta.querySelector('.fuente__texto');
    const mas = tarjeta.querySelector('.fuente__mas');

    if (texto.scrollHeight <= 90) {
      mas.remove();
    } else {
      mas.addEventListener('click', () => {
        const abierto = texto.classList.toggle('fuente__texto--abierto');
        mas.textContent = abierto ? 'Contraer fragmento' : 'Ver fragmento completo';
      });
    }

    railContenido.append(tarjeta);
  }
}

function irAFuente(numero) {
  const destino = document.getElementById(`fuente-${numero}`);
  if (!destino) return;
  destino.scrollIntoView({ behavior: 'smooth', block: 'center' });
  destino.classList.remove('fuente--resaltada');
  void destino.offsetWidth;
  destino.classList.add('fuente--resaltada');
}

document.addEventListener('click', (evento) => {
  const cita = evento.target.closest('.cita');
  if (cita) irAFuente(cita.dataset.cita);
});

/* ---------- Envío de preguntas ---------- */

async function preguntar(texto) {
  if (ocupado || !texto.trim()) return;
  ocupado = true;
  boton.disabled = true;
  if (bienvenida) bienvenida.remove();

  crearMensaje('Vos', 'usuario').cuerpo.textContent = texto;

  const espera = crearMensaje('Agente', 'agente');
  espera.cuerpo.innerHTML =
    '<div class="pensando"><span class="pensando__punto"></span><span class="pensando__punto"></span><span class="pensando__punto"></span><span>consultando la base…</span></div>';

  try {
    const respuesta = await fetch('/api/preguntar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pregunta: texto, historial })
    });

    const datos = await respuesta.json();

    if (!respuesta.ok) {
      espera.contenedor.classList.add('mensaje--error');
      espera.cuerpo.innerHTML = `<p>${escapar(datos.error || 'No se pudo obtener respuesta.')}</p>`;
      return;
    }

    espera.cuerpo.innerHTML = formatear(datos.respuesta) + renderPasos(datos.traza);
    renderFuentes(datos.fuentes);

    historial.push({ rol: 'usuario', contenido: texto });
    historial.push({ rol: 'agente', contenido: datos.respuesta });
  } catch (error) {
    espera.contenedor.classList.add('mensaje--error');
    espera.cuerpo.innerHTML =
      '<p>Se perdió la conexión con el servidor. Revisá que el servicio esté corriendo e intentá de nuevo.</p>';
  } finally {
    ocupado = false;
    boton.disabled = false;
    hilo.scrollTop = hilo.scrollHeight;
    campo.focus();
  }
}

formulario.addEventListener('submit', (evento) => {
  evento.preventDefault();
  const texto = campo.value.trim();
  campo.value = '';
  campo.style.height = 'auto';
  preguntar(texto);
});

campo.addEventListener('keydown', (evento) => {
  if (evento.key === 'Enter' && !evento.shiftKey) {
    evento.preventDefault();
    formulario.requestSubmit();
  }
});

campo.addEventListener('input', () => {
  campo.style.height = 'auto';
  campo.style.height = `${Math.min(campo.scrollHeight, 180)}px`;
});

for (const pregunta of PREGUNTAS_SUGERIDAS) {
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'sugerencia';
  boton.textContent = pregunta;
  boton.addEventListener('click', () => preguntar(pregunta));
  sugerencias.append(boton);
}

cargarEstado();
campo.focus();
