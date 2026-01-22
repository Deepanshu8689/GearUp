import { PartialType } from '@nestjs/swagger';
import { CreateSubscriptionDto } from './create-payout-subscription.dto';

export class UpdateSubscriptionDto extends PartialType(CreateSubscriptionDto) {}
