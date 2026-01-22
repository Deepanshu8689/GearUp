import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Request, Response, HttpStatus, HttpCode } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { MakePaymentDto, transferMoneyDto, VerifyAmountDto } from './dto/payment.dto';
import { Roles } from 'src/auth/decorators/role.decorators';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from 'src/auth/guard/auth.guard';
import { RolesGuard } from 'src/auth/guard/role.guard';
import { UsersType } from 'src/auth/role/user.role';


@Controller('payment')
@ApiTags("payment")
export class PaymentController {
  constructor(private readonly paymentService: PaymentService) { }

  @Roles(UsersType.Customer)
  @ApiBearerAuth('authorization')
  @UseGuards(AuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Payment by customer' })
  @Post("make-paymnet")
  make_payment(@Body() body: MakePaymentDto, @Request() req) {
    return this.paymentService.newMakePayment(body, req);
  }


  @ApiOperation({ summary: 'stripe webhoook' })
  @ApiConsumes('application/json', 'application/x-www-form-urlencoded')
  @HttpCode(200)
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  async webhook(@Request() req: Request) {
    const response = await this.paymentService.webhook(req);
    return response;
  }
  @ApiOperation({ summary: 'cashfree webhook' })
  @ApiConsumes('application/json', 'application/x-www-form-urlencoded')
  @HttpCode(200)
  @Post('webhook/cashfree')
  @HttpCode(HttpStatus.OK)
  async webhookCashfree(@Request() req: any) {
    const rawBody = req.rawBody;

    
    const response = await this.paymentService.webhookcashfree(req, rawBody);
    return response;
  }

  // @Roles(UsersType.Customer)
  // @ApiBearerAuth('authorization')
  // @UseGuards(AuthGuard, RolesGuard)
  // @ApiOperation({ summary: 'Verify wallet amount by customer' })
  // @Patch('/verify')
  // verifyWalletAmount(@Body() body: VerifyAmountDto, @Request() req) {
  //   return this.paymentService.verifyAddedAmount(req.payload.user_id, body?.razorpay_payment_id, body?.razorpay_order_id, body?.razorpay_signature);
  // }


  // @Roles(UsersType.Customer)
  // @ApiBearerAuth('authorization')
  // @UseGuards(AuthGuard,RolesGuard)
  // @ApiOperation({ summary:'Add cards by customer' })
  // @Post("make-paymnet")
  // make_payment(@Body() body: MakePaymentDto,@Request() req) {
  //   return this.paymentService.make_payment(body,req);
  // }

  // @Roles(UsersType.Customer)
  // @ApiBearerAuth('authorization')
  // @UseGuards(AuthGuard,RolesGuard)
  // @ApiOperation({ summary:'Add cards by customer' })
  // @Post("transfer_money")
  // transfer_money() {
  //   return this.paymentService.transferMoney();
  // }

  // @Roles(UsersType.Customer)
  // @ApiBearerAuth('authorization')
  // @UseGuards(AuthGuard,RolesGuard)
  // @ApiOperation({ summary:'Add cards by customer' })
  // @Get()
  // findAll() {
  //   return this.paymentService.findAll();
  // }


  // // @Patch(':id')
  // // update(@Param('id') id: string, @Body() updatePaymentDto: UpdatePaymentDto) {
  // //   return this.paymentService.update(+id, updatePaymentDto);
  // // }

  // @Delete(':id')
  // remove(@Param('id') id: string) {
  //   return this.paymentService.remove(+id);
  // }
}
