import { Controller, HttpException, Logger } from '@nestjs/common';
import { Ctx, EventPattern, Payload, RmqContext } from '@nestjs/microservices';

import { IdentityProjectionRepository } from './identity-projection.repository';

@Controller()
export class IdentityProjectionController {
  private readonly logger = new Logger(IdentityProjectionController.name);
  constructor(private readonly projections: IdentityProjectionRepository) {}

  @EventPattern<unknown>(['identity.customer.updated.v1'])
  apply(@Payload() event: unknown, @Ctx() context: RmqContext) {
    return this.receive(event, context);
  }

  private async receive(input: unknown, context: RmqContext): Promise<void> {
    const channel = context.getChannelRef(),
      message = context.getMessage();
    try {
      await this.projections.apply(input);
      channel.ack(message);
    } catch (error) {
      const permanent = error instanceof HttpException && error.getStatus() === 400;
      if (permanent) this.logger.error('Invalid Identity snapshot; send to dead-letter queue');
      channel.nack(message, false, !permanent);
    }
  }
}
