import { Injectable } from '@nestjs/common';
import { AddCardsDto, UpdateCardDto } from './dto/card.dto';
import { DbService } from 'src/db/db.service';
import { CommonService } from 'src/common/common.service';
import * as mongoose from 'mongoose';
import { StripeService } from 'src/common/helpers/stripe.service';
// import { InjectStripe } from 'nestjs-stripe';
// import Stripe from 'stripe';
@Injectable()
export class CardService {
  constructor(
    // @InjectStripe() private readonly stripe: Stripe,
    private readonly model: DbService,
    private readonly commonService: CommonService,
    private readonly stripeService: StripeService,
  ) { }

  async create(body: AddCardsDto, req) {
    try {
      let language = req.headers["language"] ?? "english"
      let user_id = new mongoose.Types.ObjectId(req.payload.user_id)
      let user = await this.model.customers.findById({ _id: user_id });
      let customer_id = user?.customer_id
      if (!customer_id) {
        const stripe_customer = await this.stripeService.createCustomer({
          name: user?.name,
          email: user?.email,
        });
        await this.model.customers.findByIdAndUpdate({ _id: user_id }, { customer_id: stripe_customer.id })
        customer_id = stripe_customer.id
      }
      let cuss = { customer: customer_id }
      await this.stripeService.attachPaymentMethod(body.payment_method_id, cuss);
      const paymentMethod = await this.stripeService.reterievePaymentMethod(body.payment_method_id);
      let card = {
        id: paymentMethod.id,
        brand: paymentMethod.card.brand,
        last4: paymentMethod.card.last4,
        exp_month: paymentMethod.card.exp_month,
        exp_year: paymentMethod.card.exp_year,
      }
      return { data: card };

    } catch (error) {
      throw new Error(
        error.raw?.message || "Failed to add payment method. Please try again."
      );
    }
  }

  async findAll(payload) {
    try {
      let { user_id } = payload
      let user = await this.model.customers.findById({ _id: new mongoose.Types.ObjectId(user_id) })

      const paymentMethods = await this.stripeService.getPaymentMethodsList({
        customer: user.customer_id,
        type: "card",
      });

      let data = paymentMethods.data.map((pm) => ({
        payment_method_id: pm.id,
        brand: pm.card.brand,
        last4: pm.card.last4,
        exp_month: pm.card.exp_month,
        exp_year: pm.card.exp_year,
      }))

      return { data: data }
    } catch (error) {
      throw error;
    }
  }

  async findOne(id: string) {
    try {
      const data = await this.model.cards.findOne({ _id: id });
      return { data: data };
    } catch (error) {
      throw error;
    }
  }

  async update(id: string, updateCardDto: UpdateCardDto, req) {
    try {
      let language = req.headers['language'] || 'english';
      const key = 'card_update';
      const localization = await this.commonService.localization(language, key);
      await this.model.cards.updateOne(
        { _id: id },
        updateCardDto,
      );
      return { message: localization[language] };
    } catch (error) {
      throw error;
    }
  }

  async remove(id: string, req) {
    try {
      let language = req.headers['language'] || 'english';
      const key = 'card_delete';
      const localization = await this.commonService.localization(language, key);
      let detachedPaymentMethod = await this.stripeService.detachPaymentMethod(id);
      return { message: localization[language] };
    } catch (error) {
      throw error;
    }
  }

  async setup_intent(req) {
    try {
      const setupIntent = await this.stripeService.createSetupIntent({
        customer: req.payload.customer_id,
      });
      return { clientSecret: setupIntent.client_secret };
    } catch (error) {
      throw error
    }
  }
}
