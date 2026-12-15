import type { Ctx, Item } from '../ports';

const TIPO: Record<string, string> = { ELIMINACIONES_MASIVAS: 'Borrado masivo', MODIFICACION_SOSPECHOSA: 'Modificacion directa', ALTA_DIRECTA: 'Alta directa', MANUAL: 'Reporte manual' };
const TIPO_TXT: Record<string, string> = { ELIMINACIONES_MASIVAS: 'Borrado masivo', MODIFICACION_SOSPECHOSA: 'Modificación directa', ALTA_DIRECTA: 'Alta directa', MANUAL: 'Reporte manual' };

/** Avisa de un incidente NUEVO a quien esté suscrito (correo de Santa). Nunca lanza: un aviso fallido no debe frenar la captura. */
export async function notificarIncidente(ctx: Ctx, inc: Item) {
  if (!ctx.notificador) return;
  const afectados = (inc.afectados as string[]) ?? [];
  const cuando = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone: process.env.ZONA_HORARIA || 'America/Guayaquil' }).format(new Date(inc.creado_en));
  const url = process.env.APP_URL;
  const mensaje = [
    'NORTH POLE · Delivery Center — Centro de Seguridad',
    '',
    `Se detectó un incidente de criticidad ${inc.criticidad}.`,
    '',
    `Tipo:       ${TIPO_TXT[inc.tipo] ?? inc.tipo}`,
    `Motivo:     ${inc.motivo}`,
    `Registros:  ${afectados.length} → ${afectados.slice(0, 20).join(', ')}${afectados.length > 20 ? ', …' : ''}`,
    `Detectado:  ${cuando} (hora de Ecuador)`,
    `Referencia: ${inc.pk}`,
    '',
    'Qué hacer: entra como Santa → Centro de seguridad → Preparar recuperación.',
    'Nada se restaura sin tu aprobación; si lo ves necesario, activa el modo seguro.',
    ...(url ? ['', url] : []),
    '',
    '— Aviso automático enviado por Amazon SNS. No responder a este correo.',
  ].join('\n');
  try {
    await ctx.notificador.publicar({ asunto: `[${inc.criticidad}] North Pole: incidente - ${TIPO[inc.tipo] ?? inc.tipo}`, mensaje, criticidad: inc.criticidad });
  } catch (e) {
    console.error('No se pudo enviar la alerta del incidente', inc.pk, e);
  }
}
