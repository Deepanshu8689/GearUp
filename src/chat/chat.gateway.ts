import { UseGuards } from '@nestjs/common';
import {
    MessageBody,
    OnGatewayConnection,
    OnGatewayDisconnect,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
} from '@nestjs/websockets';
// import { Server } from 'http';
import { Server, Socket } from 'socket.io';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { SocketGuard } from 'src/auth/guard/socket.guard';
import { ChatService } from './chat.service';
import {
    CreateConnectionDto,
    GetMessageDto,
    SendMessageDto,
} from './dto/chat.dto';
import { findBookingListDto } from 'src/booking/dto/booking.dto';
import { BookingService } from 'src/booking/booking.service';
import * as moment from 'moment';

interface CustomSocket extends Socket {
    user: any;
}

@WebSocketGateway({
    cors: {
        origin: '*',
    },
})

//  @UseGuards(SocketGuard)
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
    constructor(private readonly chatService: ChatService, private readonly booking_service: BookingService) { }
    @WebSocketServer()
    server: Server;

    async handleConnection(socket: CustomSocket) {
        let token
        token = socket.handshake.headers.token;
        if (!token) {
            token = socket.handshake.query.token;
        }
        let type = socket.handshake.query.type;
        console.log("type.........", type);


        if (type === "flutter") {
            console.log("in flutter update socket id.................................");

            const update_socketId = await this.chatService.update_socket_id(
                token,
                socket?.id,
            );
        }
        socket.emit('connected', 'Socket connected');
    }

    async handleDisconnect(socket: CustomSocket) {
        let token
        token = socket.handshake.headers.token;
        // let Bearer_token = token.split(' ')[1];
        if (!token) {
            token = socket.handshake.query.token;
        }
        console.log('Disconnect socket ......................................', token);
        const update_socketId = await this.chatService.update_socket_id(
            token,
            socket?.id,
        );
        socket.emit('disconnected', 'Socket disconnected');
    }

    @UseGuards(SocketGuard)
    @SubscribeMessage('create-connection')
    async handleCreateConnection(
        socket: CustomSocket,
        body: CreateConnectionDto,
    ) {
        let user_data
        let user_detail
        let booking
        console.log('payload.......', socket.user);
        console.log('create_connection_event.................', body);
        let response;
        if (socket.user.scope === 'driver') {
            booking = await this.chatService.bookingDetail(body.booking_id)
            response = await this.chatService.create_connection(
                socket.user.user_id,
                booking.customer_id,
                socket.user.scope
            );
            user_data = await this.chatService.findDriver(socket.user.user_id)
            user_detail = await this.chatService.findCustomer(booking.customer_id)


        } else if (socket.user.scope === 'customer') {
            booking = await this.chatService.bookingDetail(body.booking_id)
            response = await this.chatService.create_connection(
                booking.driver_id,
                socket.user.user_id,
                socket.user.scope
            );
            user_data = await this.chatService.findCustomer(socket.user.user_id)
            user_detail = await this.chatService.findDriver(booking.driver_id)


        }
        // socket.emit('create-connection', response);
        let data = {
            response,
            user_detail: user_detail,
            booking: booking._id
        }
        this.server.to(user_data.socket_id)
            .emit('create-connection', data);
        // this.server.to(user_data.socket_id)
        // .emit('create-connection', response,user_detail,booking._id);


    }


    @UseGuards(SocketGuard)
    @SubscribeMessage('socket_booking_accepted')
    async socket_booking_accepted(socket: CustomSocket, body: any) {
        const booking_id = body.booking_id;

        let data = await this.booking_service.socket_booking_accepted(booking_id)
        const { socketIds, booking_details }: any = data
        console.log('socket_booking_accepted === booking_details', {
            _id: booking_details._id,
            booking_id: booking_details.booking_id,
            schedule_date: moment(booking_details.schedule_date).format('lll'),
            pickup_address: booking_details.pickup_address,
            drop_address: booking_details.drop_address,
        })
        console.log('socket_booking_accepted === socketIds', socketIds)
        socketIds.forEach((socketId) => {
            this.server.to(socketId).emit("socket_booking_accepted", { booking: booking_details });
        });
    }

    @UseGuards(SocketGuard)
    @SubscribeMessage('leave-connection')
    async handleLeaveConnection(
        socket: CustomSocket,
        body: CreateConnectionDto,
    ) {
        console.log('payload.......', socket.user);
        console.log('Left connection ----->', body);
        let response;
        if (socket.user.scope === 'driver') {
            console.log('Driver left connection')
            response = await this.chatService.leave_connection(
                socket.user.user_id,
                socket.user.scope
            );
        } else if (socket.user.scope === 'customer') {
            console.log('Customer left connection')
            response = await this.chatService.leave_connection(

                socket.user.user_id,
                socket.user.scope
            );
        }
        socket.emit('leave-connection', response);
    }

    @UseGuards(SocketGuard)
    @SubscribeMessage('send-message')
    async handleSendMessage(socket: CustomSocket, body: SendMessageDto) {
        try {
            let data
            let connection: any = await this.chatService.get_connection(
                body.connection_id,
            );
            console.log('Connection -------->', connection);
            console.log('Body -------->', body);

            // const socketIds = [
            //   connection.driver_id.socket_id,
            //   connection.customer_id.socket_id,
            // ];
            if (socket.user.scope === "driver") {
                data = await this.chatService.findCustomer(connection.customer_id)
            } else {
                data = await this.chatService.findDriver(connection.driver_id)
            }

            console.log('Data -------->', data);

            let response = await this.chatService.send_message(
                body.connection_id,
                connection.customer_id._id,
                connection.driver_id._id,
                body.message,
                socket.user.scope,
                body.booking_id
            );
            console.log('Response -------->', response);
            // console.log('ddds', response);
            // socket.emit('send-message', response);
            this.server.to(data.socket_id).emit('get_message', response);
        } catch (error) {
            console.log(error);
            this.server.to(socket.id).emit('error', error.message);
        }
    }

    @UseGuards(SocketGuard)
    @SubscribeMessage('getAllMessages')
    async handleGetAllMessage(socket: CustomSocket, body: GetMessageDto) {
        try {
            // console.log('dddsgfhgfhghj');
            let data: any = await this.chatService.getAllMessage(body.connection_id, body.booking_id);
            // console.log('ddds', data);

            this.server.to(socket.id).emit('getAllMessages', { data: data });
        } catch (error) {
            console.log(error);
            this.server.to(socket.id).emit('error', error.message);
        }
    }

    @UseGuards(SocketGuard)
    @SubscribeMessage('ReadMessages')
    async handleReadMessage(socket: CustomSocket, body: GetMessageDto) {
        try {
            // console.log('dddsgfhgfhghj');

            let data: any = await this.chatService.read_Message(body.connection_id, socket.user.scope, body.booking_id);

            // console.log('ddds', data);

            this.server.to(socket.id).emit('ReadMessages', "READ MESSAGE SUCCESSFULLY");
        } catch (error) {
            console.log(error);
            this.server.to(socket.id).emit('error', error.message);
        }
    }

    @UseGuards(SocketGuard)
    @SubscribeMessage('UnreadMessage')
    async handleUnreadMessage(socket: CustomSocket, body: GetMessageDto) {
        try {
            console.log("socket_id....................",socket.id);
            
            let data: any = await this.chatService.unreadMessageCount(socket.user.scope, body.booking_id);
            console.log("data....", data);
            let response={
                count:data.UnreadCount||0 
            }
            this.server.to(data.user.socket_id).emit('UnreadMessage', response);
        } catch (error) {
            console.log(error);
            this.server.to(socket.id).emit('error', error.message);
        }
    }

    @UseGuards(SocketGuard)
    @SubscribeMessage('booking_detail')
    async handlebookingdetail(socket: CustomSocket, body: findBookingListDto) {
        console.log('payload.......', socket.user);
        const user_id = socket.user.user_id;

        let response = await this.booking_service.findBookingWithSocket(body.id, socket.user);
        console.log('driver........', response);


        let response_driver = await this.booking_service.findBookingWithSocketForDriver(body.id);
        console.log('driver........', response);


        this.server
            .to(response.driver_id.socket_id)
            .emit('booking_detail', response_driver);

        this.server
            .to(response.customer_id.socket_id)
            .emit('booking_detail', response);
    }


    @UseGuards(SocketGuard)
    @SubscribeMessage('current_ride_request')
    async CurrentRideRequest(socket: CustomSocket) {
        console.log('payload.......', socket.user);
        const user_id = socket.user.user_id;

        let response = await this.booking_service.current_ride_request_socket(user_id)
        console.log("response......", response);

        let data = {
            booking: response.booking,
            generated_at: response.driver.currently_send_ride_request_generate_at,
        }
        console.log("response.driver.socket_id", response.driver.socket_id);

        this.server
            .to(response.driver.socket_id)
            .emit('current_ride_request', data);


    }


    @UseGuards(SocketGuard)
    @SubscribeMessage('waiting_charge_noti')
    async WaitingChargeNoti(socket: CustomSocket, body: findBookingListDto) {
        console.log("running waiting charge socket................................");

        console.log('payload.......', socket.user);
        const user_id = socket.user.user_id;
        console.log(socket.id);


        const response: any = await this.booking_service.socketWaitingChargeNoti(body.id)

        console.log("response...................stop charges................", response);

        this.server
            .to(response.data.driver).to(response.data.customer)
            .emit('waiting_charge_noti', response.data.booking);


    }




}
