import { Global, Module } from '@nestjs/common';
import { CommonService } from './common.service';
import { TwilioModule } from 'nestjs-twilio';
import { FirebaseModule } from 'nestjs-firebase';
import { MailerModule } from '@nestjs-modules/mailer';
import { HandlebarsAdapter } from '@nestjs-modules/mailer/dist/adapters/handlebars.adapter';
import { join } from 'path';
import { StripeService } from './helpers/stripe.service';
import Stripe from 'stripe';
import { RazorpayService } from './helpers/razorpay-helper.service';
import { CashfreeService } from './helpers/cashfree-helper.service';
const admin = require('firebase-admin');
const path = require('path');
console.log("path", path.resolve(__dirname, '../../', 'utrav-3e30b-firebase-adminsdk-fbsvc-0a3b87abf1.json'));
const serviceAccount = require(
  path.resolve(__dirname, '../../', 'utrav-3e30b-firebase-adminsdk-fbsvc-0a3b87abf1.json'),
);
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

@Global()
@Module({

  imports: [TwilioModule.forRootAsync({
    useFactory: () => ({

      accountSid: process.env.TWILIO_SID,
      authToken: process.env.TWILIO_AUTH_TOKEN


    })
  }),
  // FirebaseModule.forRoot({
  //   googleApplicationCredential: {
  //     projectId: process.env.PROJECT_ID,
  //     clientEmail: process.env.CLIENT_EMAIL,
  //     privateKey: process.env.PRIVATE_KEY.replace(/\\n/g, '\n')
  //   }
  // }),
  MailerModule.forRoot({
    transport: {
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: process.env.NODEMAILER_MAIL,
        pass: process.env.NODEMAILER_PASSWORD
      },
      tls: {
        rejectUnauthorized: false
      }
    },
    template: {
      dir: join(__dirname, '../email-template/'), //process.cwd() + '/dist/templates/',
      adapter: new HandlebarsAdapter(),
      options: {
        strict: false,
      },
    },
  })


  ],
  providers: [CommonService,
    StripeService,
    RazorpayService,
    CashfreeService,
    {
      provide: 'FIREBASE_ADMIN',
      useFactory: () => {
        if (!admin.apps.length) {
          admin.initializeApp({
            credential: admin.credential.cert(serviceAccount),
            // Add any other configuration options here if needed
          });
        }
        return admin;
      },
    },
  ],

  exports: [CommonService, 'FIREBASE_ADMIN', StripeService, RazorpayService, CashfreeService]
})
export class CommonModule { }
