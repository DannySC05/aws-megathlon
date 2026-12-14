import { SFNClient, StartExecutionCommand } from '@aws-sdk/client-sfn';
import type { Workflow } from '../ports';

/** Step Functions Standard: el nombre de ejecución es determinista (plan + revisión). */
export class SfnWorkflow implements Workflow {
  constructor(
    private arn: string,
    private sfn = new SFNClient({}),
  ) {}

  async start(name: string, input: { planId: string; revision: number }) {
    try {
      const r = await this.sfn.send(new StartExecutionCommand({ stateMachineArn: this.arn, name, input: JSON.stringify(input) }));
      return { iniciado: true, ref: r.executionArn };
    } catch (e: any) {
      if (e?.name === 'ExecutionAlreadyExists') return { iniciado: false, existente: true };
      throw e;
    }
  }
}
