import { UseGuards } from '@nestjs/common';
import {
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';

import { Socket, Server } from 'socket.io';

import { AuthGuard } from 'src/auth/guard/auth.guard';

import { SocketGuard } from 'src/auth/guard/socket.guard';
import {
  CreateBookingDto,
  UpdateTipPaymentTypeDto,
  driverResponseDto,
  findBookingListDto,
} from './dto/booking.dto';
import { BookingService } from './booking.service';
import { EventEmitter2 } from '@nestjs/event-emitter';

interface CustomSocket extends Socket {
  user: any;
}

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})

//  @UseGuards(SocketGuard)
export class BookingGateway
  implements OnGatewayConnection, OnGatewayDisconnect {

  @WebSocketServer()
  server: Server;

  handleConnection(socket: CustomSocket) {
    // socket.emit('connected', 'Socket connected');
  }

  handleDisconnect(socket: CustomSocket) {
    // socket.emit('disconnected', 'Socket disconnected');
  }

  async socket_data(event: any, response: any) {
    try {
      this.server.emit(event, response)
    }
    catch (err) {
      throw err;
    }
  }


}
