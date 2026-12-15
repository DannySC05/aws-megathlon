import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';
import type { Notificador } from '../ports';

/** Publica en un tema de Amazon SNS; las suscripciones (p. ej. correo) reciben el aviso. */
export class SnsNotificador implements Notificador {
  constructor(
    private topicArn: string,
    private sns = new SNSClient({}),
  ) {}

  async publicar(n: { asunto: string; mensaje: string; criticidad: string }) {
    await this.sns.send(
      new PublishCommand({
        TopicArn: this.topicArn,
        Subject: n.asunto.slice(0, 99),
        Message: n.mensaje,
        MessageAttributes: { criticidad: { DataType: 'String', StringValue: n.criticidad } },
      }),
    );
  }
}

/** Local: el aviso se escribe en la consola del servidor de desarrollo. */
export class ConsolaNotificador implements Notificador {
  enviados: { asunto: string; mensaje: string; criticidad: string }[] = [];
  async publicar(n: { asunto: string; mensaje: string; criticidad: string }) {
    this.enviados.push(n);
    console.log(`\n[ALERTA SIMULADA · ${n.criticidad}] ${n.asunto}\n${n.mensaje}\n`);
  }
}
