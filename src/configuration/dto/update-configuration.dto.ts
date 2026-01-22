import { ApiProperty, PartialType } from '@nestjs/swagger';
import { CreateConfigurationDto } from './create-configuration.dto';

export class UpdateConfigurationDto {
  @ApiProperty()
  product_name: String;

  @ApiProperty({
    type: Object,
    properties: {
      email: { type: 'string' },
      call: { type: 'string' },
      skype: { type: 'string' },
    },
    required: false,
  })
  support: { email: string; call: string; skype: string };

  @ApiProperty({
    type: Object,
    properties: {
      twilio_account_sid: { type: 'string' },
      twilio_auth_token: { type: 'string' },
      twilio_phone_number: { type: 'string' },
    },
    required: false,
  })
  twilio: {
    twilio_account_sid: string;
    twilio_auth_token: string;
    twilio_phone_number: string;
  };

  @ApiProperty()
  payout_mode: string;

  @ApiProperty()
  payout_type: string[];

  @ApiProperty()
  payout_type_fleet: string[];

  // @ApiProperty({
  //   type: Object,
  //   properties: {
  //     key: { type: 'string' },
  //     secret: { type: 'string' },
  //   },
  //   required: false,
  // })
  // stripe: {
  //   key: string;
  //   secret: string;
  // };

  @ApiProperty({
    type: Object,
    properties: {
      key: { type: 'string' },
      secret: { type: 'string' },
      webhook: { type: 'string' },
      x_account: { type: 'string' },
    },
    required: false,
  })
  razorpay: {
    key: string;
    secret: string;
    webhook: string;
    x_account: string;
  };
  @ApiProperty({
    type: Object,
    properties: {
      app_id: { type: 'string' },
      secret_key: { type: 'string' },
      webhook: { type: 'string' },
      payout_app_id: { type: 'string' },
      payout_secret_key: { type: 'string' },
    },
    required: false,
  })
  cashfree: {
    key: string;
    secret: string;
    webhook: string;
    payout_app_id: string;
    payout_secret_key: string;
  };

  @ApiProperty({
    type: Object,
    properties: {
      key: { type: 'string' },
      secret: { type: 'string' },
      webhook: { type: 'string' },
    },
    required: false,
  })
  stripe: { key: string; secret: string, webhook: string };

  @ApiProperty({
    type: Object,
    properties: {
      gateway: { type: 'string' },
      currency: { type: 'string' },
    }
  })
  payment: { gateway: string; currency: string };


  @ApiProperty({
    type: Object,
    properties: {
      tax_keyword: { type: 'string' },
      tax_keyword_hindi: { type: 'string' },
      tax_percentage: { type: 'string' },
    },
    required: false,
  })
  tax: { tax_keyword: string; tax_percentage: string; tax_keyword_hindi: string };


  @ApiProperty()
  fcm_key: String;

  @ApiProperty({
    type: Object,
    properties: {
      AppEmail: { type: 'string' },
      AppPassword: { type: 'string' },
    },
    required: false,
  })
  email_creds: { AppEmail: string; AppPassword: string };

  @ApiProperty({
    type: Object,
    properties: {
      facebook_url: { type: 'string' },
      instagram_url: { type: 'string' },
      youtube_url: { type: 'string' },
    },
    required: false,
  })
  social_links: {
    facebook_url: string;
    instagram_url: string;
    youtube_url: string;
  };

  @ApiProperty({
    enum: ['stripe', 'razorpay', 'cashfree'],
    default: 'stripe',
    description: 'Set payment mode (stripe or razorpay)',
  })
  payment_mode: 'stripe' | 'razorpay' | 'cashfree';

  @ApiProperty({
    type: Object,
    properties: {
      card: { type: 'boolean' },
      wallet: { type: 'boolean' },
      cash: { type: 'boolean' },
    },
    default: {
      card: true,
      wallet: true,
      cash: true
    },
    description: 'Set payment method (card, wallet or cash)',
  })
  payment_method: {
    card: boolean;
    wallet: boolean;
    cash: boolean;
  };
}

