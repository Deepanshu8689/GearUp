import { Injectable } from '@nestjs/common';

import { DbService } from 'src/db/db.service';
import { BookingService } from 'src/booking/booking.service';
import mongoose from 'mongoose';
import { EarningAggregation } from './earning.aggregation';
import { CommonService } from 'src/common/common.service';
import { StripeService } from 'src/common/helpers/stripe.service';
import { RazorpayService } from 'src/common/helpers/razorpay-helper.service';
import puppeteer from 'puppeteer';
import { Response } from 'express';
import * as Handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';
import { CashfreeService } from 'src/common/helpers/cashfree-helper.service';
import * as momentTz from 'moment-timezone';
// import { log } from 'console';
// import Stripe from 'stripe';
// import { InjectStripe } from 'nestjs-stripe';
@Injectable()
export class EarningService {
  constructor(
    private readonly model: DbService,
    private readonly bookingService: BookingService,
    private readonly earningAggregation: EarningAggregation,
    private readonly commonService: CommonService,
    private readonly stripeService: StripeService,
    private readonly razorpayService: RazorpayService,
    private readonly cashfreeService: CashfreeService,
    // @InjectStripe() private readonly stripe: Stripe,
  ) { }
  async create(booking_id) {
    try {
      const booking =
        await this.bookingService.find_booking_with_id(booking_id);
      await this.model.driverEarnings.create({
        driver_id: booking.driver_id,
        booking_id: booking._id,
        amount: booking.total_amount,
      });

      return { message: 'collect cash successfully' };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async findAll(driver_id, status) {
    try {
      let payment;
      let booking;
      let i = 0;
      let no_of_trips = 0;
      let tips_from_rider = 0;
      let total_trips_amount = 0;
      let total_tax_amount = 0;
      let amount_to_be_paid = 0;
      let app_commission = 0;
      let cash_you_have = 0;
      let total_amount_to_be_paid = 0;
      let you_need_to_pay = 0;
      let calculate_amount_with_commission = 0;
      let driver_referral_amount = 0;
      let unpaid_cash = 0;
      let settled_cash = 0;
      let amount_paid = 0;
      let payment_status = '';
      let driver = await this.model.drivers.findOne({ _id: driver_id });
      payment = await this.model.payments.find({
        driver_id: new mongoose.Types.ObjectId(driver_id),
      });

      let payment_cash = await this.model.payments.find({
        driver_id: new mongoose.Types.ObjectId(driver_id),
        payment_type: 'cash',
      });

      const driverRefferalsAdded = await this.model.wallet.find({
        driver_id: driver_id,
        wallet_type: { $in: ['from_driver_refer', 'for_owner_refer'] },
        status: 'add',
      });

      const driverRefferalsSubtracted = await this.model.wallet.find({
        driver_id: driver_id,
        wallet_type: { $in: ['from_driver_refer', 'for_owner_refer'] },
        status: 'deduct',
      });

      if (status.status === 'total') {
        for (let data of payment) {
          booking = await this.model.booking.findOne({ _id: data.booking_id });
          if (
            data?.payout_to_driver === 'completed' &&
            data?.payment_type !== 'cash'
          ) {
            amount_paid +=
              booking.total_amount -
              booking.gst -
              Number(data.commision_amount);
          }
          const gst = booking?.commission_type === 'pass' ? 0 : booking?.gst;
          no_of_trips += 1;
          tips_from_rider += booking?.tip_driver;
          total_trips_amount +=
            booking?.total_amount - booking?.tip_driver - gst;
          total_tax_amount += gst;
          amount_to_be_paid += booking?.total_amount - gst;
          app_commission += Number(data?.commision_amount);
        }
        for (let cash_data of payment_cash) {
          booking = await this.model.booking.findOne({
            _id: cash_data.booking_id,
          });
          const gst = booking?.commission_type === 'pass' ? 0 : booking?.gst;
          if (cash_data.pending_amount_status !== 'no_due') {
            unpaid_cash = cash_data.amount;
          } else {
            settled_cash = cash_data.amount - cash_data.commision_amount - gst;
          }
          cash_you_have += cash_data.amount;
        }
        for (let driverReferral of driverRefferalsAdded) {
          driver_referral_amount += driverReferral?.amount;
        }
        calculate_amount_with_commission =
          amount_to_be_paid - app_commission - amount_paid - settled_cash;
        if (calculate_amount_with_commission < unpaid_cash) {
          you_need_to_pay = unpaid_cash - calculate_amount_with_commission;
        } else {
          total_amount_to_be_paid =
            amount_to_be_paid - app_commission - unpaid_cash - settled_cash;
        }
        const convertcurrencydata = {
          no_of_trips: no_of_trips,
          tips_from_rider: tips_from_rider,
          total_trips_amount: total_trips_amount,
          amount_to_be_paid: amount_to_be_paid,
          app_commission: app_commission,
          total_amount_to_be_paid: total_amount_to_be_paid,
          cash_you_have: cash_you_have,
          you_need_to_pay: you_need_to_pay,
        };
        const response =
          await this.bookingService.convert_currency_for_driver_wallet(
            driver.preferred_currency,
            convertcurrencydata,
          );
        return {
          data: {
            no_of_trips: parseFloat(no_of_trips.toFixed(2)),
            tips_from_rider: parseFloat(
              response.convertedTipsFromRider.toFixed(2),
            ),
            total_tax_amount: parseFloat(total_tax_amount.toFixed(2)),
            total_trips_amount: parseFloat(
              response.convertedTotalTripsAmount.toFixed(2),
            ),
            amount_to_be_paid:
              parseFloat(response.convertedAmountToBePaid.toFixed(2)) +
              parseFloat(driver_referral_amount?.toFixed(2)) || 0,
            app_commission: parseFloat(
              response.convertedAppCommission.toFixed(2),
            ),
            total_amount_to_be_paid:
              parseFloat(response.convertedTotalAmountToBePaid.toFixed(2)) ||
              0 + parseFloat(driver_referral_amount?.toFixed(2)) ||
              0,
            cash_you_have: parseFloat(response.convertedCashYouHave.toFixed(2)),
            you_need_to_pay: parseFloat(
              response.convertedYouNeedToPay.toFixed(2),
            ),
            driver_referral_amount:
              parseFloat(driver_referral_amount?.toFixed(2)) || 0,
          },
        };
      } else if (status.status === 'weekly') {
        const weeklyData = {};
        for (let data of payment) {
          const booking = await this.model.booking.findOne({
            _id: data.booking_id,
          });
          // Calculate the week starting from Sunday
          const createdAt = new Date(data.created_at);
          const dayOfWeek = createdAt.getDay();
          const startOfWeek = new Date(createdAt);
          startOfWeek.setDate(createdAt.getDate() - dayOfWeek);
          startOfWeek.setHours(0, 0, 0, 0);
          const endOfWeek = new Date(startOfWeek);
          endOfWeek.setDate(startOfWeek.getDate() + 6);
          endOfWeek.setHours(23, 59, 59, 999);
          const weekKey = `${startOfWeek.toISOString()} to ${endOfWeek.toISOString()}`;
          if (!weeklyData[weekKey]) {
            weeklyData[weekKey] = {
              no_of_trips: 0,
              tips_from_rider: 0,
              total_tax_amount: 0,
              total_trips_amount: 0,
              amount_to_be_paid: 0,
              amount_paid: 0,
              app_commission: 0,
              cash_you_have: 0,
              total_amount_to_be_paid: 0,
              you_need_to_pay: 0,
              payout_initiated: 0,
              pending_amount_pay_on: 0,
              driver_referral_amount: 0,
              refferal_amount_paid: 0,
              paid_commission: 0,
              unpaid_cash: 0,
              settled_cash: 0,
              cash_commission_paid_on: 0,
            };
          }

          const gst = booking?.commission_type === 'pass' ? 0 : booking?.gst;

          if (
            data?.payout_to_driver === 'completed' &&
            data?.payment_type !== 'cash'
          ) {
            weeklyData[weekKey].amount_paid +=
              booking.total_amount - gst - Number(data.commision_amount);
            weeklyData[weekKey].payout_initiated = data.payout_initiated;
          }

          weeklyData[weekKey].no_of_trips += 1;
          weeklyData[weekKey].tips_from_rider += booking.tip_driver;
          weeklyData[weekKey].total_tax_amount += gst;
          weeklyData[weekKey].amount_to_be_paid += booking.total_amount - gst;
          weeklyData[weekKey].total_trips_amount +=
            booking.total_amount - booking.tip_driver - gst;
          weeklyData[weekKey].app_commission += Number(data.commision_amount);
          weeklyData[weekKey].pending_amount_pay_on =
            data.pending_amount_pay_on;
        }
        for (let cash_data of payment_cash) {
          const booking = await this.model.booking.findOne({
            _id: cash_data.booking_id,
          });
          // Calculate the week starting from Sunday
          const createdAt = new Date(cash_data.created_at);
          const dayOfWeek = createdAt.getDay();
          const startOfWeek = new Date(createdAt);
          startOfWeek.setDate(createdAt.getDate() - dayOfWeek);
          startOfWeek.setHours(0, 0, 0, 0);
          const endOfWeek = new Date(startOfWeek);
          endOfWeek.setDate(startOfWeek.getDate() + 6);
          endOfWeek.setHours(23, 59, 59, 999);
          const weekKey = `${startOfWeek.toISOString()} to ${endOfWeek.toISOString()}`;
          if (!weeklyData[weekKey]) {
            weeklyData[weekKey] = {
              no_of_trips: 0,
              tips_from_rider: 0,
              total_tax_amount: 0,
              total_trips_amount: 0,
              amount_to_be_paid: 0,
              amount_paid: 0,
              app_commission: 0,
              cash_you_have: 0,
              total_amount_to_be_paid: 0,
              you_need_to_pay: 0,
              payout_initiated: null,
              pending_amount_pay_on: null,
              driver_referral_amount: 0,
              refferal_amount_paid: 0,
              paid_commission: 0,
              unpaid_cash: 0,
              settled_cash: 0,
              cash_commission_paid_on: 0,
            };
          }

          const gst = booking?.commission_type === 'pass' ? 0 : booking?.gst;

          if (cash_data.pending_amount_status !== 'no_due') {
            weeklyData[weekKey].unpaid_cash += cash_data.amount;
          } else {
            weeklyData[weekKey].settled_cash +=
              cash_data.amount - gst - Number(cash_data.commision_amount);
            weeklyData[weekKey].cash_commission_paid_on =
              cash_data.pending_amount_pay_on;
            weeklyData[weekKey].paid_commission +=
              Number(cash_data.commision_amount) + gst;
          }

          weeklyData[weekKey].cash_you_have += cash_data.amount;
        }
        for (let reffer of driverRefferalsAdded) {
          // Calculate the week starting from Sunday
          const createdAt = new Date(reffer.created_at);
          const dayOfWeek = createdAt.getDay();
          const startOfWeek = new Date(createdAt);
          startOfWeek.setDate(createdAt.getDate() - dayOfWeek);
          startOfWeek.setHours(0, 0, 0, 0);
          const endOfWeek = new Date(startOfWeek);
          endOfWeek.setDate(startOfWeek.getDate() + 6);
          endOfWeek.setHours(23, 59, 59, 999);
          const weekKey = `${startOfWeek.toISOString()} to ${endOfWeek.toISOString()}`;
          if (!weeklyData[weekKey]) {
            weeklyData[weekKey] = {
              no_of_trips: 0,
              tips_from_rider: 0,
              total_tax_amount: 0,
              total_trips_amount: 0,
              amount_to_be_paid: 0,
              amount_paid: 0,
              app_commission: 0,
              cash_you_have: 0,
              total_amount_to_be_paid: 0,
              you_need_to_pay: 0,
              payout_initiated: null,
              pending_amount_pay_on: null,
              driver_referral_amount: 0,
              refferal_amount_paid: 0,
              paid_commission: 0,
              unpaid_cash: 0,
              settled_cash: 0,
              cash_commission_paid_on: 0,
            };
          }

          weeklyData[weekKey].driver_referral_amount += reffer?.amount;
        }

        for (let reffer of driverRefferalsSubtracted) {
          // Calculate the week starting from Sunday
          const createdAt = new Date(reffer.created_at);
          const dayOfWeek = createdAt.getDay();
          const startOfWeek = new Date(createdAt);
          startOfWeek.setDate(createdAt.getDate() - dayOfWeek);
          startOfWeek.setHours(0, 0, 0, 0);
          const endOfWeek = new Date(startOfWeek);
          endOfWeek.setDate(startOfWeek.getDate() + 6);
          endOfWeek.setHours(23, 59, 59, 999);
          const weekKey = `${startOfWeek.toISOString()} to ${endOfWeek.toISOString()}`;
          if (!weeklyData[weekKey]) {
            weeklyData[weekKey] = {
              no_of_trips: 0,
              tips_from_rider: 0,
              total_tax_amount: 0,
              total_trips_amount: 0,
              amount_to_be_paid: 0,
              amount_paid: 0,
              app_commission: 0,
              cash_you_have: 0,
              total_amount_to_be_paid: 0,
              you_need_to_pay: 0,
              payout_initiated: null,
              pending_amount_pay_on: null,
              driver_referral_amount: 0,
              refferal_amount_paid: 0,
              paid_commission: 0,
              unpaid_cash: 0,
              settled_cash: 0,
              cash_commission_paid_on: 0,
            };
          }
          weeklyData[weekKey].refferal_amount_paid += reffer?.amount;
        }

        // Calculate total_amount_to_be_paid and you_need_to_pay for each week
        for (let weekKey in weeklyData) {
          const weekData = weeklyData[weekKey];
          let pending_refferal = 0;
          if (
            weekData?.refferal_amount_paid < weekData?.driver_referral_amount
          ) {
            pending_refferal =
              weekData?.driver_referral_amount - weekData?.refferal_amount_paid;
          }
          const calculate_amount_with_commission =
            weekData.amount_to_be_paid -
            weekData.app_commission +
            pending_refferal -
            weekData.amount_paid -
            weekData.settled_cash;

          if (calculate_amount_with_commission > 0) {
            if (calculate_amount_with_commission < weekData.unpaid_cash) {
              weekData.you_need_to_pay =
                weekData.unpaid_cash - calculate_amount_with_commission;
            } else {
              weekData.total_amount_to_be_paid =
                weekData.amount_to_be_paid -
                weekData.app_commission -
                weekData.settled_cash -
                weekData.unpaid_cash +
                pending_refferal -
                weekData.amount_paid;
            }
          }

          if (weekData?.total_amount_to_be_paid < 0) {
            weekData.total_amount_to_be_paid = 0;
          }
        }

        // Format the response
        const formattedData = [];
        for (let weekKey in weeklyData) {
          const [startOfWeek, endOfWeek] = weekKey.split(' to ');
          const weekData = weeklyData[weekKey];
          const startOfWeekDate = new Date(startOfWeek);
          const endOfWeekDate = new Date(endOfWeek);
          console.log('you_need_to_pay', weekData.you_need_to_pay);
          if (weekData.you_need_to_pay > 0) {
            console.log('you_need_to_pay', weekData.you_need_to_pay);
            payment_status = 'due';
          } else {
            payment_status = 'no_due';
          }

          const convertcurrencydata = {
            tips_from_rider: weekData.tips_from_rider.toFixed(2),
            total_trips_amount: weekData.total_trips_amount.toFixed(2),
            amount_to_be_paid: weekData.amount_to_be_paid.toFixed(2),
            amount_paid: weekData.amount_paid.toFixed(2),
            app_commission: weekData.app_commission.toFixed(2),
            total_amount_to_be_paid:
              weekData.total_amount_to_be_paid.toFixed(2),
            cash_you_have: weekData.cash_you_have.toFixed(2),
            you_need_to_pay: weekData.you_need_to_pay.toFixed(2),
          };

          // Convert currency
          const response =
            await this.bookingService.convert_currency_for_driver_wallet(
              driver.preferred_currency,
              convertcurrencydata,
            );
          formattedData.push({
            week_start: startOfWeekDate.getTime(),
            week_end: endOfWeekDate.getTime(),
            no_of_trips: weekData.no_of_trips,
            tips_from_rider: parseFloat(
              response.convertedTipsFromRider.toFixed(2),
            ),
            total_tax_amount: parseFloat(weekData.total_tax_amount.toFixed(2)),
            total_trips_amount: parseFloat(
              response.convertedTotalTripsAmount.toFixed(2),
            ),
            amount_to_be_paid: parseFloat(
              response.convertedAmountToBePaid.toFixed(2),
            ),
            amount_paid: parseFloat(response.convertedAmountPaid.toFixed(2)),
            app_commission: parseFloat(
              response.convertedAppCommission.toFixed(2),
            ),
            cash_you_have: parseFloat(response.convertedCashYouHave.toFixed(2)),
            total_amount_to_be_paid: parseFloat(
              response.convertedTotalAmountToBePaid.toFixed(2),
            ),
            you_need_to_pay: parseFloat(
              response.convertedYouNeedToPay.toFixed(2),
            ),
            payment_status: payment_status,
            payout_initiated: weekData.payout_initiated || null,
            pending_amount_pay_on: weekData.pending_amount_pay_on || null,
            driver_referral_amount:
              parseFloat(weekData?.driver_referral_amount?.toFixed(2) || 0) ||
              0,
            cash_commission_paid_on: weekData.cash_commission_paid_on || null,
            paid_commission:
              parseFloat(weekData?.paid_commission?.toFixed(2) || 0) || 0,
          });
        }
        return { weeklyData: formattedData };
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async newEarningListing(user_id, status, isFleet) {
    try {
      const payments = await this.model.payments.find({
        [isFleet ? 'fleet_id' : 'driver_id']: isFleet ? isFleet : user_id,
      });

      const driver = await this.model.drivers.findOne({
        _id: isFleet ? isFleet : user_id,
      });

      const cashPayments = payments.filter((p) => p.payment_type === 'cash');
      console.log("cash payments----------", cashPayments)

      const driverRefferalsAdded = await this.model.wallet.find({
        [isFleet ? 'fleet_id' : 'driver_id']: isFleet ? isFleet : user_id,
        wallet_type: { $in: ['from_driver_refer', 'for_owner_refer'] },
        status: 'add',
      });

      const driverRefferalsSubtracted = await this.model.wallet.find({
        [isFleet ? 'fleet_id' : 'driver_id']: isFleet ? isFleet : user_id,
        wallet_type: { $in: ['from_driver_refer', 'for_owner_refer'] },
        status: 'deduct',
      });

      const config = await this.model.appConfiguration.findOne({});

      /* ===========================
         TOTAL EARNINGS
      ============================*/
      if (status.status === 'total') {
        let no_of_trips = 0;
        let tips_from_rider = 0;
        let total_trips_amount = 0;
        let total_tax_amount = 0;
        let amount_to_be_paid = 0;
        let app_commission = 0;
        let cash_you_have = 0;
        let total_amount_to_be_paid = 0;
        let you_need_to_pay = 0;
        let amount_paid = 0;
        let unpaid_cash = 0;
        let settled_cash = 0;
        let driver_referral_amount = 0;
        for (const p of payments) {
          no_of_trips += 1;
          const tip = Number(p.tip_amount || 0);
          tips_from_rider += tip;
          total_trips_amount += Number(p.amount || 0) - tip;
          amount_to_be_paid += Number(p.amount || 0);
          app_commission += Number(p.commision_amount || 0);
          // :white_tick: GST handled properly
          total_tax_amount += Number(p.admin_gst_amount || 0);
          if (p.payout_to_driver === 'completed' && p.payment_type !== 'cash') {
            amount_paid += Number(p.payout_amount || 0);
          }
        }
        for (const c of cashPayments) {
          cash_you_have += Number(c.amount || 0);
          if (c.pending_amount_status !== 'no_due') {
            unpaid_cash += Number(c.amount || 0);
          } else {
            settled_cash += Number(c.payout_amount || 0);
          }
        }
        for (const r of driverRefferalsAdded) {
          driver_referral_amount += Number(r.amount || 0);
        }
        const calculate_amount_with_commission =
          amount_to_be_paid -
          app_commission +
          driver_referral_amount -
          amount_paid -
          settled_cash;

        if (calculate_amount_with_commission < unpaid_cash) {
          you_need_to_pay = unpaid_cash - calculate_amount_with_commission;
        } else {
          total_amount_to_be_paid =
            amount_to_be_paid -
            app_commission -
            unpaid_cash -
            settled_cash +
            driver_referral_amount -
            amount_paid;
        }
        const convertcurrencydata = {
          no_of_trips,
          tips_from_rider,
          total_trips_amount,
          amount_to_be_paid,
          app_commission,
          total_amount_to_be_paid,
          cash_you_have,
          you_need_to_pay,
          total_tax_amount,
          cancellation_amount: driver?.cancellation_charges || 0,
        };
        const response =
          await this.bookingService.convert_currency_for_driver_wallet(
            config?.currency || 'USD',
            convertcurrencydata,
          );
        return {
          data: {
            no_of_trips,
            tips_from_rider: Number(response.convertedTipsFromRider.toFixed(2)),
            total_tax_amount: Number(
              response.convertedTotalTaxAmount?.toFixed(2) ??
              total_tax_amount.toFixed(2),
            ),
            total_trips_amount: Number(
              response.convertedTotalTripsAmount.toFixed(2),
            ),
            amount_to_be_paid:
              Number(response.convertedAmountToBePaid.toFixed(2)) +
              Number(driver_referral_amount.toFixed(2)),
            app_commission: Number(response.convertedAppCommission.toFixed(2)),
            total_amount_to_be_paid:
              Number(response.convertedTotalAmountToBePaid.toFixed(2)),
            // Number(driver_referral_amount.toFixed(2)),
            cash_you_have: Number(response.convertedCashYouHave.toFixed(2)),
            you_need_to_pay: Number(response.convertedYouNeedToPay.toFixed(2)),
            driver_referral_amount: Number(driver_referral_amount.toFixed(2)),
            cancellation_fee: Number(response.convertedCancellationAmount.toFixed(2)),
          },
        };
      }
      /* ===========================
         WEEKLY EARNINGS
      ============================*/
      if (status.status === 'weekly') {
        const weeklyData = {};

        // const getWeekKey = (date) => {
        //   const d = new Date(date);
        //   const day = d.getDay();
        //   const start = new Date(d);
        //   start.setDate(d.getDate() - day);
        //   start.setHours(0, 0, 0, 0);
        //   const end = new Date(start);
        //   end.setDate(start.getDate() + 6);
        //   end.setHours(23, 59, 59, 999);
        //   return `${start.toISOString()} to ${end.toISOString()}`;
        // };

        const getWeekKey = (date) => {
          const start = momentTz
            .tz(date, 'Asia/Kolkata')
            .startOf('isoWeek'); // Monday

          const end = momentTz(start)
            .endOf('isoWeek'); // Sunday

          return `${start.toISOString()} to ${end.toISOString()}`;
        };

        /* ===========================
           WEEKLY REFERRALS (ALWAYS)
        ============================ */
        const weeklyReferralMap = {};

        for (const r of driverRefferalsAdded) {
          const key = getWeekKey(r.created_at);
          weeklyReferralMap[key] =
            (weeklyReferralMap[key] || 0) + Number(r.amount || 0);
        }

        for (const r of driverRefferalsSubtracted) {
          const key = getWeekKey(r.created_at);
          weeklyReferralMap[key] =
            (weeklyReferralMap[key] || 0) - Number(r.amount || 0);
        }

        /* ===========================
           INIT WEEKS FROM REFERRALS
        ============================ */
        for (const key in weeklyReferralMap) {
          if (!weeklyData[key]) {
            weeklyData[key] = {
              no_of_trips: 0,
              tips_from_rider: 0,
              total_tax_amount: 0,
              total_trips_amount: 0,
              amount_to_be_paid: 0,
              amount_paid: 0,
              app_commission: 0,
              cash_you_have: 0,
              total_amount_to_be_paid: 0,
              you_need_to_pay: 0,
              unpaid_cash: 0,
              settled_cash: 0,
              payout_initiated: null,
              pending_amount_pay_on: null,
              driver_referral_amount: weeklyReferralMap[key], // ✅ referral only week
              refferal_amount_paid: 0,
              paid_commission: 0,
              cash_commission_paid_on: 0,
            };
          }
        }

        /* ===========================
           PAYMENTS (IF ANY)
        ============================ */
        for (const p of payments) {
          const key = getWeekKey(p.created_at);

          if (!weeklyData[key]) {
            weeklyData[key] = {
              no_of_trips: 0,
              tips_from_rider: 0,
              total_tax_amount: 0,
              total_trips_amount: 0,
              amount_to_be_paid: 0,
              amount_paid: 0,
              app_commission: 0,
              cash_you_have: 0,
              total_amount_to_be_paid: 0,
              you_need_to_pay: 0,
              unpaid_cash: 0,
              settled_cash: 0,
              payout_initiated: p?.payout_initiated || null,
              pending_amount_pay_on: p?.pending_amount_pay_on || null,
              driver_referral_amount: weeklyReferralMap[key] || 0,
              refferal_amount_paid: 0,
              paid_commission: 0,
              cash_commission_paid_on: 0,
            };
          }

          const w = weeklyData[key];
          const tip = Number(p.tip_amount || 0);

          w.no_of_trips += 1;
          w.tips_from_rider += tip;
          w.total_trips_amount += Number(p.amount || 0) - tip;
          w.amount_to_be_paid += Number(p.amount || 0);
          w.app_commission += Number(p.commision_amount || 0);
          w.total_tax_amount += Number(p.admin_gst_amount || 0);

          if (p.payout_to_driver === 'completed' && p.payment_type !== 'cash') {
            w.amount_paid += Number(p.payout_amount || 0);
          }

          if (p.payment_type === 'cash') {
            w.cash_you_have += Number(p.amount || 0);
            if (p.pending_amount_status !== 'no_due') {
              w.unpaid_cash += Number(p.amount || 0);
            } else {
              w.settled_cash += Number(p.payout_amount || 0);
              w.cash_commission_paid_on = p.pending_amount_pay_on;
              w.paid_commission += Number(p.commision_amount);
            }
          }
        }

        /* ===========================
           FINAL WEEKLY CALC
        ============================ */
        const formattedData = [];

        for (const key in weeklyData) {
          const [start, end] = key.split(' to ');
          const w = weeklyData[key];

          const calc =
            (w.amount_to_be_paid - w.app_commission + w.driver_referral_amount) -
            w.amount_paid -
            w.settled_cash;

          if (calc < w.unpaid_cash) {
            w.you_need_to_pay = w.unpaid_cash - calc;
          } else {
            w.total_amount_to_be_paid = calc - w.unpaid_cash;
          }

          formattedData.push({
            week_start: new Date(start).getTime(),
            week_end: new Date(end).getTime(),
            no_of_trips: w.no_of_trips,
            tips_from_rider: Number(w.tips_from_rider.toFixed(2)),
            total_tax_amount: Number(w.total_tax_amount.toFixed(2)),
            total_trips_amount: Number(w.total_trips_amount.toFixed(2)),
            amount_to_be_paid: Number(w.amount_to_be_paid.toFixed(2)) + Number(w.driver_referral_amount.toFixed(2)),
            amount_paid: Number(w.amount_paid.toFixed(2)),
            app_commission: Number(w.app_commission.toFixed(2)),
            cash_you_have: Number(w.cash_you_have.toFixed(2)),
            total_amount_to_be_paid: Number(
              w.total_amount_to_be_paid.toFixed(2),
            ),
            you_need_to_pay: Number(w.you_need_to_pay.toFixed(2)),
            payment_status: w.you_need_to_pay > 0 ? 'due' : 'no_due',
            payout_initiated: w.payout_initiated,
            pending_amount_pay_on: w.pending_amount_pay_on,
            driver_referral_amount: Number(w.driver_referral_amount.toFixed(2)),
            cash_commission_paid_on: w.cash_commission_paid_on,
            paid_commission: Number(w.paid_commission.toFixed(2)),
            cancellation_fee: Number(driver?.cancellation_charges || 0),
          });
        }

        console.log("formattedData", formattedData);

        return { weeklyData: formattedData };
      }

    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async findAllFleetEarning(fleet_id, status) {
    try {
      let payment;
      let booking;
      let i = 0;
      let no_of_trips = 0;
      let tips_from_rider = 0;
      let total_trips_amount = 0;
      let total_tax_amount = 0;
      let amount_to_be_paid = 0;
      let app_commission = 0;
      let cash_you_have = 0;
      let total_amount_to_be_paid = 0;
      let you_need_to_pay = 0;
      let calculate_amount_with_commission = 0;
      let driver_referral_amount = 0;
      let unpaid_cash = 0;
      let settled_cash = 0;
      let amount_paid = 0;
      let payment_status = '';
      let fleet = await this.model.Fleet.findOne({ _id: fleet_id });
      console.log('fleet', fleet);
      console.log('fleet_id', fleet_id);
      console.log('expected', '69313ee92f989fab6ce0b63a');
      payment = await this.model.payments.find({
        fleet_id: fleet_id,
      });

      console.log('payment', payment);

      let payment_cash = await this.model.payments.find({
        fleet_id: fleet_id,
        payment_type: 'cash',
      });

      const driverRefferalsAdded = await this.model.wallet.find({
        fleet_id: fleet_id,
        wallet_type: { $in: ['from_driver_refer', 'for_owner_refer'] },
        status: 'add',
      });

      const driverRefferalsSubtracted = await this.model.wallet.find({
        fleet_id: fleet_id,
        wallet_type: { $in: ['from_driver_refer', 'for_owner_refer'] },
        status: 'deduct',
      });

      if (status.status === 'total') {
        for (let data of payment) {
          booking = await this.model.booking.findOne({ _id: data.booking_id });
          if (
            data?.payout_to_driver === 'completed' &&
            data?.payment_type !== 'cash'
          ) {
            amount_paid +=
              booking.total_amount -
              booking.gst -
              Number(data.commision_amount);
          }
          const gst = booking?.commission_type === 'pass' ? 0 : booking?.gst;
          no_of_trips += 1;
          tips_from_rider += booking?.tip_driver;
          total_trips_amount +=
            booking?.total_amount - booking?.tip_driver - gst;
          total_tax_amount += gst;
          amount_to_be_paid += booking?.total_amount - gst;
          app_commission += Number(data?.commision_amount);
        }
        for (let cash_data of payment_cash) {
          booking = await this.model.booking.findOne({
            _id: cash_data.booking_id,
          });
          const gst = booking?.commission_type === 'pass' ? 0 : booking?.gst;
          if (cash_data.pending_amount_status !== 'no_due') {
            unpaid_cash = cash_data.amount;
          } else {
            settled_cash = cash_data.amount - cash_data.commision_amount - gst;
          }
          cash_you_have += cash_data.amount;
        }
        for (let driverReferral of driverRefferalsAdded) {
          driver_referral_amount += driverReferral?.amount;
        }
        calculate_amount_with_commission =
          amount_to_be_paid - app_commission - amount_paid - settled_cash;
        if (calculate_amount_with_commission < unpaid_cash) {
          you_need_to_pay = unpaid_cash - calculate_amount_with_commission;
        } else {
          total_amount_to_be_paid =
            amount_to_be_paid - app_commission - unpaid_cash - settled_cash;
        }
        const convertcurrencydata = {
          no_of_trips: no_of_trips,
          tips_from_rider: tips_from_rider,
          total_trips_amount: total_trips_amount,
          amount_to_be_paid: amount_to_be_paid,
          app_commission: app_commission,
          total_amount_to_be_paid: total_amount_to_be_paid,
          cash_you_have: cash_you_have,
          you_need_to_pay: you_need_to_pay,
        };
        const response =
          await this.bookingService.convert_currency_for_driver_wallet(
            'USD',
            convertcurrencydata,
          );
        return {
          data: {
            no_of_trips: parseFloat(no_of_trips.toFixed(2)),
            tips_from_rider: parseFloat(
              response.convertedTipsFromRider.toFixed(2),
            ),
            total_tax_amount: parseFloat(total_tax_amount.toFixed(2)),
            total_trips_amount: parseFloat(
              response.convertedTotalTripsAmount.toFixed(2),
            ),
            amount_to_be_paid:
              parseFloat(response.convertedAmountToBePaid.toFixed(2)) +
              parseFloat(driver_referral_amount?.toFixed(2)) || 0,
            app_commission: parseFloat(
              response.convertedAppCommission.toFixed(2),
            ),
            total_amount_to_be_paid:
              parseFloat(response.convertedTotalAmountToBePaid.toFixed(2)) ||
              0 + parseFloat(driver_referral_amount?.toFixed(2)) ||
              0,
            cash_you_have: parseFloat(response.convertedCashYouHave.toFixed(2)),
            you_need_to_pay: parseFloat(
              response.convertedYouNeedToPay.toFixed(2),
            ),
            driver_referral_amount:
              parseFloat(driver_referral_amount?.toFixed(2)) || 0,
          },
        };
      } else if (status.status === 'weekly') {
        const weeklyData = {};
        for (let data of payment) {
          const booking = await this.model.booking.findOne({
            _id: data.booking_id,
          });
          // Calculate the week starting from Sunday
          const createdAt = new Date(data.created_at);
          const dayOfWeek = createdAt.getDay();
          const startOfWeek = new Date(createdAt);
          startOfWeek.setDate(createdAt.getDate() - dayOfWeek);
          startOfWeek.setHours(0, 0, 0, 0);
          const endOfWeek = new Date(startOfWeek);
          endOfWeek.setDate(startOfWeek.getDate() + 6);
          endOfWeek.setHours(23, 59, 59, 999);
          const weekKey = `${startOfWeek.toISOString()} to ${endOfWeek.toISOString()}`;
          if (!weeklyData[weekKey]) {
            weeklyData[weekKey] = {
              no_of_trips: 0,
              tips_from_rider: 0,
              total_tax_amount: 0,
              total_trips_amount: 0,
              amount_to_be_paid: 0,
              amount_paid: 0,
              app_commission: 0,
              cash_you_have: 0,
              total_amount_to_be_paid: 0,
              you_need_to_pay: 0,
              payout_initiated: 0,
              pending_amount_pay_on: 0,
              driver_referral_amount: 0,
              refferal_amount_paid: 0,
              paid_commission: 0,
              unpaid_cash: 0,
              settled_cash: 0,
              cash_commission_paid_on: 0,
            };
          }

          const gst = booking?.commission_type === 'pass' ? 0 : booking?.gst;

          if (
            data?.payout_to_driver === 'completed' &&
            data?.payment_type !== 'cash'
          ) {
            weeklyData[weekKey].amount_paid +=
              booking.total_amount - gst - Number(data.commision_amount);
            weeklyData[weekKey].payout_initiated = data.payout_initiated;
          }

          weeklyData[weekKey].no_of_trips += 1;
          weeklyData[weekKey].tips_from_rider += booking.tip_driver;
          weeklyData[weekKey].total_tax_amount += gst;
          weeklyData[weekKey].amount_to_be_paid += booking.total_amount - gst;
          weeklyData[weekKey].total_trips_amount +=
            booking.total_amount - booking.tip_driver - gst;
          weeklyData[weekKey].app_commission += Number(data.commision_amount);
          weeklyData[weekKey].pending_amount_pay_on =
            data.pending_amount_pay_on;
        }
        for (let cash_data of payment_cash) {
          const booking = await this.model.booking.findOne({
            _id: cash_data.booking_id,
          });
          // Calculate the week starting from Sunday
          const createdAt = new Date(cash_data.created_at);
          const dayOfWeek = createdAt.getDay();
          const startOfWeek = new Date(createdAt);
          startOfWeek.setDate(createdAt.getDate() - dayOfWeek);
          startOfWeek.setHours(0, 0, 0, 0);
          const endOfWeek = new Date(startOfWeek);
          endOfWeek.setDate(startOfWeek.getDate() + 6);
          endOfWeek.setHours(23, 59, 59, 999);
          const weekKey = `${startOfWeek.toISOString()} to ${endOfWeek.toISOString()}`;
          if (!weeklyData[weekKey]) {
            weeklyData[weekKey] = {
              no_of_trips: 0,
              tips_from_rider: 0,
              total_tax_amount: 0,
              total_trips_amount: 0,
              amount_to_be_paid: 0,
              amount_paid: 0,
              app_commission: 0,
              cash_you_have: 0,
              total_amount_to_be_paid: 0,
              you_need_to_pay: 0,
              payout_initiated: null,
              pending_amount_pay_on: null,
              driver_referral_amount: 0,
              refferal_amount_paid: 0,
              paid_commission: 0,
              unpaid_cash: 0,
              settled_cash: 0,
              cash_commission_paid_on: 0,
            };
          }

          const gst = booking?.commission_type === 'pass' ? 0 : booking?.gst;

          if (cash_data.pending_amount_status !== 'no_due') {
            weeklyData[weekKey].unpaid_cash += cash_data.amount;
          } else {
            weeklyData[weekKey].settled_cash +=
              cash_data.amount - gst - Number(cash_data.commision_amount);
            weeklyData[weekKey].cash_commission_paid_on =
              cash_data.pending_amount_pay_on;
            weeklyData[weekKey].paid_commission +=
              Number(cash_data.commision_amount) + gst;
          }

          weeklyData[weekKey].cash_you_have += cash_data.amount;
        }
        for (let reffer of driverRefferalsAdded) {
          // Calculate the week starting from Sunday
          const createdAt = new Date(reffer.created_at);
          const dayOfWeek = createdAt.getDay();
          const startOfWeek = new Date(createdAt);
          startOfWeek.setDate(createdAt.getDate() - dayOfWeek);
          startOfWeek.setHours(0, 0, 0, 0);
          const endOfWeek = new Date(startOfWeek);
          endOfWeek.setDate(startOfWeek.getDate() + 6);
          endOfWeek.setHours(23, 59, 59, 999);
          const weekKey = `${startOfWeek.toISOString()} to ${endOfWeek.toISOString()}`;
          if (!weeklyData[weekKey]) {
            weeklyData[weekKey] = {
              no_of_trips: 0,
              tips_from_rider: 0,
              total_tax_amount: 0,
              total_trips_amount: 0,
              amount_to_be_paid: 0,
              amount_paid: 0,
              app_commission: 0,
              cash_you_have: 0,
              total_amount_to_be_paid: 0,
              you_need_to_pay: 0,
              payout_initiated: null,
              pending_amount_pay_on: null,
              driver_referral_amount: 0,
              refferal_amount_paid: 0,
              paid_commission: 0,
              unpaid_cash: 0,
              settled_cash: 0,
              cash_commission_paid_on: 0,
            };
          }

          weeklyData[weekKey].driver_referral_amount += reffer?.amount;
        }

        for (let reffer of driverRefferalsSubtracted) {
          // Calculate the week starting from Sunday
          const createdAt = new Date(reffer.created_at);
          const dayOfWeek = createdAt.getDay();
          const startOfWeek = new Date(createdAt);
          startOfWeek.setDate(createdAt.getDate() - dayOfWeek);
          startOfWeek.setHours(0, 0, 0, 0);
          const endOfWeek = new Date(startOfWeek);
          endOfWeek.setDate(startOfWeek.getDate() + 6);
          endOfWeek.setHours(23, 59, 59, 999);
          const weekKey = `${startOfWeek.toISOString()} to ${endOfWeek.toISOString()}`;
          if (!weeklyData[weekKey]) {
            weeklyData[weekKey] = {
              no_of_trips: 0,
              tips_from_rider: 0,
              total_tax_amount: 0,
              total_trips_amount: 0,
              amount_to_be_paid: 0,
              amount_paid: 0,
              app_commission: 0,
              cash_you_have: 0,
              total_amount_to_be_paid: 0,
              you_need_to_pay: 0,
              payout_initiated: null,
              pending_amount_pay_on: null,
              driver_referral_amount: 0,
              refferal_amount_paid: 0,
              paid_commission: 0,
              unpaid_cash: 0,
              settled_cash: 0,
              cash_commission_paid_on: 0,
            };
          }
          weeklyData[weekKey].refferal_amount_paid += reffer?.amount;
        }

        // Calculate total_amount_to_be_paid and you_need_to_pay for each week
        for (let weekKey in weeklyData) {
          const weekData = weeklyData[weekKey];
          let pending_refferal = 0;
          if (
            weekData?.refferal_amount_paid < weekData?.driver_referral_amount
          ) {
            pending_refferal =
              weekData?.driver_referral_amount - weekData?.refferal_amount_paid;
          }
          const calculate_amount_with_commission =
            weekData.amount_to_be_paid -
            weekData.app_commission +
            pending_refferal -
            weekData.amount_paid -
            weekData.settled_cash;

          if (calculate_amount_with_commission > 0) {
            if (calculate_amount_with_commission < weekData.unpaid_cash) {
              weekData.you_need_to_pay =
                weekData.unpaid_cash - calculate_amount_with_commission;
            } else {
              weekData.total_amount_to_be_paid =
                weekData.amount_to_be_paid -
                weekData.app_commission -
                weekData.settled_cash -
                weekData.unpaid_cash +
                pending_refferal -
                weekData.amount_paid;
            }
          }

          if (weekData?.total_amount_to_be_paid < 0) {
            weekData.total_amount_to_be_paid = 0;
          }
        }

        // Format the response
        const formattedData = [];
        for (let weekKey in weeklyData) {
          const [startOfWeek, endOfWeek] = weekKey.split(' to ');
          const weekData = weeklyData[weekKey];
          const startOfWeekDate = new Date(startOfWeek);
          const endOfWeekDate = new Date(endOfWeek);
          console.log('you_need_to_pay', weekData.you_need_to_pay);
          if (weekData.you_need_to_pay > 0) {
            console.log('you_need_to_pay', weekData.you_need_to_pay);
            payment_status = 'due';
          } else {
            payment_status = 'no_due';
          }

          const convertcurrencydata = {
            tips_from_rider: weekData.tips_from_rider.toFixed(2),
            total_trips_amount: weekData.total_trips_amount.toFixed(2),
            amount_to_be_paid: weekData.amount_to_be_paid.toFixed(2),
            amount_paid: weekData.amount_paid.toFixed(2),
            app_commission: weekData.app_commission.toFixed(2),
            total_amount_to_be_paid:
              weekData.total_amount_to_be_paid.toFixed(2),
            cash_you_have: weekData.cash_you_have.toFixed(2),
            you_need_to_pay: weekData.you_need_to_pay.toFixed(2),
          };

          // Convert currency
          const response =
            await this.bookingService.convert_currency_for_driver_wallet(
              'USD',
              convertcurrencydata,
            );
          formattedData.push({
            week_start: startOfWeekDate.getTime(),
            week_end: endOfWeekDate.getTime(),
            no_of_trips: weekData.no_of_trips,
            tips_from_rider: parseFloat(
              response.convertedTipsFromRider.toFixed(2),
            ),
            total_tax_amount: parseFloat(weekData.total_tax_amount.toFixed(2)),
            total_trips_amount: parseFloat(
              response.convertedTotalTripsAmount.toFixed(2),
            ),
            amount_to_be_paid: parseFloat(
              response.convertedAmountToBePaid.toFixed(2),
            ),
            amount_paid: parseFloat(response.convertedAmountPaid.toFixed(2)),
            app_commission: parseFloat(
              response.convertedAppCommission.toFixed(2),
            ),
            cash_you_have: parseFloat(response.convertedCashYouHave.toFixed(2)),
            total_amount_to_be_paid: parseFloat(
              response.convertedTotalAmountToBePaid.toFixed(2),
            ),
            you_need_to_pay: parseFloat(
              response.convertedYouNeedToPay.toFixed(2),
            ),
            payment_status: payment_status,
            payout_initiated: weekData.payout_initiated || null,
            pending_amount_pay_on: weekData.pending_amount_pay_on || null,
            driver_referral_amount:
              parseFloat(weekData?.driver_referral_amount?.toFixed(2) || 0) ||
              0,
            cash_commission_paid_on: weekData.cash_commission_paid_on || null,
            paid_commission:
              parseFloat(weekData?.paid_commission?.toFixed(2) || 0) || 0,
          });
        }
        return { weeklyData: formattedData };
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async generatePayoutPdf(res: Response, driver_id: string, status: any) {
    try {
      const payoutData = await this.newEarningListing(driver_id, status, null);

      const driver = await this.model.drivers.findOne({
        _id: driver_id,
      });

      const config = await this.model.appConfiguration.findOne({});
      const currency_symbol = this.commonService.getPrefferedCurrencySymbol(
        config?.currency,
      );

      let html: string;

      const language = this.commonService.getUserLanguage(null, driver);

      if (status.status === 'total') {
        const template = await this.model.EmailTemplateModel.findOne({
          name: 'total-payout',
        });

        const content = template[language] || template.english;

        const compiledTemplate = Handlebars.compile(content.body);

        html = compiledTemplate({
          ...payoutData?.data,
          driver_name: driver?.name,
          driver_phone: driver?.phone,
          driver_email: driver?.email,
          created_at: new Date().toDateString(),
          currency_symbol: currency_symbol,
        });
      } else {
        const template = await this.model.EmailTemplateModel.findOne({
          name: 'weekly-payout',
        });

        const content = template[language] || template.english;

        const formattedWeeks = payoutData.weeklyData.map((w) => ({
          ...w,
          week_start: new Date(w.week_start).toDateString(),
          week_end: new Date(w.week_end).toDateString(),
        }));

        const compiledTemplate = Handlebars.compile(content.body);

        html = compiledTemplate({
          weeks: formattedWeeks,
          driver_name: driver?.name,
          driver_phone: driver?.phone,
          driver_email: driver?.email,
          created_at: new Date().toDateString(),
          currency_symbol: currency_symbol,
        });
      }

      const browser = await puppeteer.launch({
        headless: true,
        executablePath: '/usr/bin/google-chrome',
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });

      const page = await browser.newPage();
      await page.setContent(html, {
        waitUntil: 'networkidle0',
      });

      const pdfBuffer = await page.pdf({
        format: 'A4',
        printBackground: true,
        scale: 0.85,
      });

      await browser.close();

      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${status.status}-payouts.pdf"`,
        'Content-Length': pdfBuffer.length,
      });

      return res.end(pdfBuffer);
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }


  async AdminEarningListing(body, fleet_id: string) {
    try {
      let options = await this.commonService.set_options(body.page, body.limit);
      let data_to_aggregate;
      const start_date = parseInt(body.start_date);
      const end_date = parseInt(body.end_date);
      const match: any = {};
      if (fleet_id) {
        match.fleet_id = fleet_id;
      }

      console.log(body, "body")

      if (body.start_date && body.end_date) {
        data_to_aggregate = [
          await this.earningAggregation.DateFilterMatch(start_date, end_date, match),
          await this.earningAggregation.bookingIdLoopup(),
          await this.earningAggregation.project(),
          await this.earningAggregation.face_set(options),
        ];
      } else if (body.status === 'today') {
        data_to_aggregate = [
          await this.earningAggregation.Todaymatch(match),
          await this.earningAggregation.bookingIdLoopup(),
          await this.earningAggregation.project(),
          await this.earningAggregation.face_set(options),
        ];
      } else if (body.status === 'week') {
        data_to_aggregate = [
          await this.earningAggregation.Weekmatch(match),
          await this.earningAggregation.bookingIdLoopup(),
          await this.earningAggregation.project(),
          await this.earningAggregation.face_set(options),
        ];
      } else if (body.status === 'month') {
        data_to_aggregate = [
          await this.earningAggregation.monthmatch(match),
          await this.earningAggregation.bookingIdLoopup(),
          await this.earningAggregation.project(),
          await this.earningAggregation.face_set(options),
        ];
      } else if (body.status === 'year') {
        data_to_aggregate = [
          await this.earningAggregation.Yearmatch(match),
          await this.earningAggregation.bookingIdLoopup(),
          await this.earningAggregation.project(),
          await this.earningAggregation.face_set(options),
        ];
      }
      const data = await this.model.payments.aggregate(data_to_aggregate);
      return {
        count: data[0]?.count[0]?.count,
        total_earning: data[0]?.total_earning[0]?.total_earning,
        data: data[0]?.data,
      };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async fleet_make_payment(body, fleet_id) {
    try {
      const config = await this.model.appConfiguration.findOne({});
      const payment_method = config?.payment_mode || 'STRIPE';
      const fleet_data = await this.model.Fleet.findOne({ _id: fleet_id });
      switch (payment_method.toLowerCase()) {
        case 'stripe': {
          const intent = await this.stripeService.createPaymentIntent({
            amount: Math.round(Number(body.amount) * 100),
            currency: 'usd',
            payment_method_options: {
              card: {
                setup_future_usage: 'none',
              },
            },
            customer: fleet_data?.customer_id,
            automatic_payment_methods: { enabled: true },
            metadata: {
              week_start: body.week_start,
              week_end: body.week_end,
              amount: body.amount,
              type: 'fleet_payment',
              user_id: String(fleet_id),
            },
          });
          let ephemeralKey;
          try {
            ephemeralKey = await this.stripeService.createEphemeralKey(
              { customer: fleet_data?.customer_id },
              { apiVersion: '2025-02-24.acacia' },
            );
          } catch (error) {
            console.log(error, '<---empheralkey');
          }
          return {
            client_secret: intent?.client_secret,
            amount: Math.round(body.amount),
            ephemeralKey: ephemeralKey?.secret ?? '',
            customer: fleet_data?.customer_id,
          };
        }
        case 'razorpay': {
          const notes = {
            week_start: body.week_start,
            week_end: body.week_end,
            amount: body.amount,
            purpose: 'fleet_payment',
            user_id: String(fleet_id),
          };
          const order = await this.razorpayService.createOrder(
            Number(body.amount),
            'INR',
            notes,
          );
          return {
            order_id: order.id,
            amount: order?.amount,
          };
        }

        case 'cashfree': {
          const notes = {
            week_start: body.week_start,
            week_end: body.week_end,
            amount: body.amount,
            purpose: 'fleet_payment',
            user_id: String(fleet_id),
          };

          const customer = {
            customer_id: String(fleet_id),
            customer_phone: '+' + fleet_data?.country_code + fleet_data?.phone,
            customer_email: fleet_data?.email,
            customer_name: fleet_data?.name,
          };
          console.log('amount in driver make payment', body.amount);
          const order = await this.cashfreeService.createOrder(
            Number(body.amount),
            'INR',
            customer,
            notes,
          );
          console.log('cashfree order:::::::::::::::::::', order);
          return {
            order_id: order.order_id,
            amount: order?.order_amount,
            cf_order_id: order?.cf_order_id,
            payment_sessions_id: order?.payment_session_id,
          };
        }

        default:
          throw new Error('Invalid payment method');
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async driver_make_payment(body, driver_id) {
    try {
      const config = await this.model.appConfiguration.findOne({});
      const payment_method = config?.payment_mode || 'STRIPE';
      const driver_data = await this.model.drivers.findOne({ _id: driver_id });
      switch (payment_method.toLowerCase()) {
        case 'stripe': {
          const intent = await this.stripeService.createPaymentIntent({
            amount: Math.round(Number(body.amount) * 100),
            currency: 'usd',
            payment_method_options: {
              card: {
                setup_future_usage: 'none',
              },
            },
            customer: driver_data?.customer_id,
            automatic_payment_methods: { enabled: true },
            metadata: {
              week_start: body.week_start,
              week_end: body.week_end,
              amount: body.amount,
              type: 'driver_payment',
              user_id: String(driver_data?._id),
            },
          });
          let ephemeralKey;
          try {
            ephemeralKey = await this.stripeService.createEphemeralKey(
              { customer: driver_data?.customer_id },
              { apiVersion: '2025-02-24.acacia' },
            );
          } catch (error) {
            console.log(error, '<---empheralkey');
          }
          driver_data.cancellation_charges = 0;
          await driver_data.save();
          return {
            client_secret: intent?.client_secret,
            amount: Math.round(body.amount),
            ephemeralKey: ephemeralKey?.secret ?? '',
            customer: driver_data?.customer_id,
          };
        }
        case 'razorpay': {
          const notes = {
            week_start: body.week_start,
            week_end: body.week_end,
            amount: body.amount,
            purpose: 'driver_payment',
            user_id: String(driver_data?._id),
          };
          const order = await this.razorpayService.createOrder(
            Number(body.amount),
            'INR',
            notes,
          );
          driver_data.cancellation_charges = 0;
          await driver_data.save();
          return {
            order_id: order.id,
            amount: order?.amount,
          };
        }

        case 'cashfree': {
          const notes = {
            week_start: body.week_start,
            week_end: body.week_end,
            amount: body.amount,
            purpose: 'driver_payment',
            user_id: String(driver_data?._id),
          };

          const customer = {
            customer_id: String(driver_data?._id),
            customer_phone:
              '+' + driver_data?.country_code + driver_data?.phone,
            customer_email: driver_data?.email,
            customer_name: driver_data?.name,
          };

          const order = await this.cashfreeService.createOrder(
            Number(body.amount),
            'INR',
            customer,
            notes,
          );

          driver_data.cancellation_charges = 0;
          await driver_data.save();

          return {
            order_id: order.order_id,
            amount: order?.order_amount,
            cf_order_id: order?.cf_order_id,
            payment_sessions_id: order?.payment_session_id,
          };
        }

        default:
          throw new Error('Invalid payment method');
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async export_earning(body, fleetId: string) {
    try {
      const start_date = parseInt(body.start_date);
      const end_date = parseInt(body.end_date);
      let data_to_aggregate;
      const match: any = {};
      if (fleetId) {
        match.fleet_id = fleetId;
      }
      data_to_aggregate = [
        await this.earningAggregation.DateFilterMatch(start_date, end_date, match),
        await this.earningAggregation.bookingIdLoopup(),
        await this.earningAggregation.project(),
      ];
      const data = await this.model.payments.aggregate(data_to_aggregate);
      return {
        data: data,
      };
    } catch (error) {
      console.log('error', error);
    }
  }
}
