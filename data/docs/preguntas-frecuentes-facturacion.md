# Preguntas frecuentes del proceso de facturación

> Documento de ejemplo elaborado para probar el agente. Describe el proceso interno de
> una IPS ficticia. Reemplazalo por los documentos reales de tu institución antes de
> usar el agente en operación.

## Quién puede radicar una factura

Solo el personal del área de facturación con perfil "radicador" puede enviar paquetes al
portal de la entidad responsable de pago. El auxiliar de admisiones prepara el consolidado,
pero no radica. El coordinador de facturación revisa el paquete antes del envío y deja
constancia en el acta de radicación.

## Cuál es el plazo para radicar

El paquete de facturación del mes se radica dentro de los primeros veinte días calendario
del mes siguiente a la prestación del servicio. Si el día veinte cae en fin de semana o
festivo, el plazo se corre al siguiente día hábil. Las facturas que superen ese plazo
requieren justificación escrita del coordinador de facturación.

## Qué contiene un paquete de radicación

Un paquete completo contiene cuatro elementos: el archivo XML de la factura electrónica
validado por la DIAN, el archivo JSON de RIPS asociado, los soportes clínicos exigidos por
el contrato, y el resumen de radicación firmado. Si falta cualquiera de los cuatro, la
entidad responsable de pago devuelve el paquete completo sin revisarlo.

## Cómo se corrige un paquete devuelto

Cuando llega una devolución, el radicador registra la causal en el tablero de seguimiento
dentro de las veinticuatro horas siguientes. Las devoluciones por error de estructura se
corrigen y se vuelven a radicar en el mismo ciclo. Las devoluciones por glosa clínica pasan
al comité técnico y tienen un plazo de respuesta de cinco días hábiles.

## Qué diferencia hay entre devolución y glosa

Una devolución significa que el paquete no cumplió requisitos formales y nunca entró a
auditoría: se corrige y se radica de nuevo completo. Una glosa significa que el paquete
entró a auditoría y la entidad objetó total o parcialmente un valor: se responde con
soportes, no se vuelve a radicar la factura.

## Cuándo se emite una nota débito

Se emite nota débito cuando hay que aumentar el valor de una factura ya aceptada, por
ejemplo cuando se omitió un servicio efectivamente prestado. La nota débito siempre
referencia el número y el CUFE de la factura original, y su JSON de RIPS debe mantener la
alineación de consecutivos con el documento que corrige.

## Cuándo se emite una nota crédito

Se emite nota crédito cuando hay que disminuir el valor de una factura ya aceptada, por
ejemplo cuando se facturó un servicio no prestado o se aplicó una tarifa equivocada por
encima de la pactada. También se usa para anular una factura completa cuando el error no
se puede corregir de otra forma.

## Qué se hace con los usuarios fallecidos

Antes de generar el JSON del mes, el analista depura la base contra el reporte de
novedades. Los registros de usuarios fallecidos con fecha de deceso anterior a la atención
se retiran del archivo. Después de retirarlos hay que reindexar los consecutivos, porque
dejar huecos en la numeración produce rechazo de estructura.

## Quién responde por los errores de codificación clínica

El profesional que atiende es responsable del diagnóstico y del procedimiento que registra
en la historia clínica. El área de facturación no modifica códigos clínicos: cuando detecta
una inconsistencia, devuelve el registro al profesional para corrección y deja la trazabilidad
en el sistema. Esta regla no admite excepciones, ni siquiera por cierre de mes.

## Cómo se escala un rechazo recurrente

Si la misma causal de rechazo aparece más de tres veces en un mismo ciclo, el coordinador
de facturación abre un caso con el área de sistemas. Los rechazos que se originan en el
software se documentan con el código de error, el archivo afectado y la evidencia del portal.
