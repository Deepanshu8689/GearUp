import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { send } from 'process';
import { CommonService } from 'src/common/common.service';
import { jwtConstants } from 'src/constants';
import { DbService } from 'src/db/db.service';
import * as mongosse from 'mongoose';
@Injectable()
export class ChatService {
  constructor(
    private readonly model: DbService,
    private readonly jwtService: JwtService,
    private readonly commonService: CommonService,
  ) {}

  async update_socket_id(token, socket_id) {
    try {
      const payload = await this.jwtService.verifyAsync(token, {
        secret: jwtConstants.secret,
      });

      if (payload.scope === 'customer') {
        await this.model.customers.updateOne(
          { _id: payload.user_id },
          {
            socket_id: socket_id,
            connection_id: null,
          },
        );
      } else if (payload.scope === 'driver') {
        await this.model.drivers.updateOne(
          { _id: payload.user_id },
          {
            socket_id: socket_id,
            connection_id: null,
          },
        );
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async create_connection(driver_id, customer_id, scope) {
    try {
      const find_connection_id = await this.model.connections.findOne({
        driver_id: driver_id,
        customer_id: customer_id,
      });
      if (find_connection_id) {
        if (scope === 'customer') {
          await this.model.customers.updateOne(
            { _id: customer_id },
            { connection_id: find_connection_id._id },
          );
        } else {
          await this.model.drivers.updateOne(
            { _id: driver_id },
            { connection_id: find_connection_id._id },
          );
        }
        return find_connection_id._id;
      } else {
        const create_connection = await this.model.connections.create({
          driver_id: driver_id,
          customer_id: customer_id,
        });
        if (scope === 'customer') {
          await this.model.customers.updateOne(
            { _id: customer_id },
            { connection_id: find_connection_id._id },
          );
        } else {
          await this.model.drivers.updateOne(
            { _id: driver_id },
            { connection_id: find_connection_id._id },
          );
        }
        return create_connection._id;
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async get_connection(connection_id) {
    try {
      let connection = await (
        await this.model.connections.findOne({ _id: connection_id })
      ).populate([{ path: 'driver_id' }, { path: 'customer_id' }]);
      if (!connection) {
        return { message: 'connection not found' };
      } else {
        return connection;
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  // async send_message(
  //   connection_id,
  //   customer_id,
  //   driver_id,
  //   message,
  //   send_by,
  //   booking_id,
  // ) {
  //   try {
  //     const add_message = await this.model.chats.create({
  //       connection_id: connection_id,
  //       driver_id: driver_id,
  //       customer_id: customer_id,
  //       sent_by: send_by,
  //       message: message,
  //       booking_id: booking_id,
  //       created_at: Date.now(),
  //     });
  //     if (send_by === 'driver') {
  //       const check_connection_id = await this.model.customers.findOne({
  //         _id: new mongosse.Types.ObjectId(customer_id),
  //       });
  //       if (!check_connection_id.connection_id) {
  //         let fcm_token = await this.model.sessions.find({
  //           user_id: check_connection_id._id,
  //         });
  //         let key_1 = 'message_driver';
  //         const message_title = await this.commonService.localization(
  //           check_connection_id.preferred_language,
  //           key_1,
  //         );
  //         for (const fcmtoken of fcm_token) {
  //           let push_data = {
  //             title: message_title[check_connection_id.preferred_language],
  //             message: message,
  //           };
  //           let data = {
  //             booking: booking_id,
  //             type: "chat",
  //             title: message_title[check_connection_id.preferred_language],
  //             body: message,
  //           };
  //           await this.commonService.send_notification(
  //             push_data,
  //             fcmtoken.fcm_token,
  //             data,
  //           );
  //         }
  //       }
  //     }
  //     if (send_by === 'customer') {
  //       const check_connection_id = await this.model.drivers.findOne({
  //         _id: new mongosse.Types.ObjectId(driver_id),
  //       });
  //       if (!check_connection_id.connection_id) {
  //         let fcm_token = await this.model.sessions.find({
  //           user_id: check_connection_id._id,
  //         });
  //         let key_1 = 'message_customer';
  //         const message_title = await this.commonService.localization(
  //           check_connection_id.preferred_language,
  //           key_1,
  //         );
  //         for (const fcmtoken of fcm_token) {
  //         let push_data = {
  //             title: message_title[check_connection_id.preferred_language],
  //             message: message,
  //           };
  //           let data = {
  //             booking: booking_id,
  //             type: "chat",
  //             title: message_title[check_connection_id.preferred_language],
  //             body: message,
  //           };
  //           await this.commonService.send_notification(
  //             push_data,
  //             fcmtoken.fcm_token,
  //             data,
  //           );
  //         }
  //       }
  //     }
  //     return add_message;
  //   } catch (error) {
  //     console.log('error', error);
  //     throw error;
  //   }
  // }
  async send_message(
    connection_id,
    customer_id,
    driver_id,
    message,
    send_by,
    booking_id,
  ) {
    try {
      const add_message = await this.model.chats.create({
        connection_id: connection_id,
        driver_id: driver_id,
        customer_id: customer_id,
        sent_by: send_by,
        message: message,
        booking_id: booking_id,
        created_at: Date.now(),
      });

      // =====================================================
      // DRIVER → CUSTOMER
      // =====================================================
      if (send_by === 'driver') {
        const customer = await this.model.customers.findOne({
          _id: new mongosse.Types.ObjectId(customer_id),
        });

        if (!customer?.connection_id) {
          const fcm_token = await this.model.sessions.find({
            user_id: customer._id,
          });

          const language = customer?.preferred_language || 'english';

          // ---------------- TEMPLATE FETCH ----------------
          const template = await this.model.NotificationTemplateModel.findOne({
            key: 'MESSAGE_DRIVER',
          }).lean();

          if (!template || !template[language]) {
            throw new Error('MESSAGE_DRIVER template not found');
          }

          const title = template[language].title;
          const body = template[language].body.replace('{{message}}', message);
          // ------------------------------------------------

          for (const fcmtoken of fcm_token) {
            let push_data = {
              title: title,
              message: body,
            };

            let data = {
              booking: booking_id,
              type: 'chat',
              title: title,
              body: body,
            };

            await this.commonService.send_notification(
              push_data,
              fcmtoken.fcm_token,
              data,
            );
          }
        }
      }

      // =====================================================
      // CUSTOMER → DRIVER
      // =====================================================
      if (send_by === 'customer') {
        const driver = await this.model.drivers.findOne({
          _id: new mongosse.Types.ObjectId(driver_id),
        });

        if (!driver?.connection_id) {
          const fcm_token = await this.model.sessions.find({
            user_id: driver._id,
          });

          const language = driver?.preferred_language || 'english';

          // ---------------- TEMPLATE FETCH ----------------
          const template = await this.model.NotificationTemplateModel.findOne({
            key: 'MESSAGE_CUSTOMER',
          }).lean();

          if (!template || !template[language]) {
            throw new Error('MESSAGE_CUSTOMER template not found');
          }

          const title = template[language].title;
          const body = template[language].body.replace('{{message}}', message);
          // ------------------------------------------------

          for (const fcmtoken of fcm_token) {
            let push_data = {
              title: title,
              message: body,
            };

            let data = {
              booking: booking_id,
              type: 'chat',
              title: title,
              body: body,
            };

            await this.commonService.send_notification(
              push_data,
              fcmtoken.fcm_token,
              data,
            );
          }
        }
      }

      return add_message;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async getAllMessage(connection_id, booking_id) {
    try {
      const data = await this.model.chats.find({
        connection_id: connection_id,
        booking_id: booking_id,
      });
      return data;
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async read_Message(connection_id, scope, booking_id) {
    try {
      if (scope === 'driver') {
        const update = await this.model.chats.updateMany(
          {
            connection_id: connection_id,
            sent_by: 'customer',
            booking_id: booking_id,
          },
          { read: true },
        );
      } else if (scope === 'customer') {
        const update = await this.model.chats.updateMany(
          {
            connection_id: connection_id,
            sent_by: 'driver',
            booking_id: booking_id,
          },
          { read: true },
        );
      }
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }

  async leave_connection(id, scope) {
    try {
      if (scope === 'customer') {
        await this.model.customers.updateOne(
          { _id: id },
          { connection_id: null },
        );
      } else {
        await this.model.drivers.updateOne(
          { _id: id },
          { connection_id: null },
        );
      }
      return { message: 'connection leave successfully' };
    } catch (error) {
      console.log('error', error);
    }
  }

  async findCustomer(id) {
    try {
      const data = await this.model.customers.findOne({ _id: id });
      return data;
    } catch (error) {
      throw error;
    }
  }

  async findDriver(id) {
    try {
      const data = await this.model.drivers.findOne({ _id: id });
      return data;
    } catch (error) {
      throw error;
    }
  }

  async bookingDetail(id) {
    try {
      const booking = await this.model.booking.findOne({ _id: id });
      return booking;
    } catch (error) {
      throw error;
    }
  }

  async unreadMessageCount(scope, booking_id) {
    try {
      let UnreadCount = 0;
      let user;
      if (scope === 'driver') {
        const driver_id = await this.model.chats.find({
          booking_id: booking_id,
          read: false,
          sent_by: 'customer',
        });
        user = await this.model.drivers.findOne({
          _id: driver_id[0]?.driver_id,
        });
        UnreadCount = await this.model.chats.countDocuments({
          booking_id: booking_id,
          read: false,
          sent_by: 'customer',
        });
      } else {
        const customer_id = await this.model.chats.find({
          booking_id: booking_id,
          read: false,
          sent_by: 'driver',
        });
        user = await this.model.customers.findOne({
          _id: customer_id[0]?.customer_id,
        });
        UnreadCount = await this.model.chats.countDocuments({
          booking_id: booking_id,
          read: false,
          sent_by: 'driver',
        });
      }
      return { UnreadCount: UnreadCount, user: user };
    } catch (error) {
      console.log('error', error);
      throw error;
    }
  }
}
