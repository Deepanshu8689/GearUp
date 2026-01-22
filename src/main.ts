import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger, ValidationPipe } from '@nestjs/common';

import * as fs from 'fs'
import * as cors from 'cors'
import * as bodyParser from 'body-parser';
import { json } from 'express';



const SSL = process.env.SSL || false
const PORT = process.env.LOCAL_PORT;
const CERT = process.env.SSL_CERT;
const PRIV_KEY = process.env.SSL_PRIV_KEY;

async function bootstrap() {

  let httpsOptions = {}
  if (SSL == "true") {
    httpsOptions = {
      key: fs.readFileSync(PRIV_KEY),
      cert: fs.readFileSync(CERT),
    };
  }
  const app = SSL == "true" ? await NestFactory.create(AppModule, { httpsOptions, rawBody: true }) : await NestFactory.create(AppModule, { rawBody: true });

  app.use(
    json({
      verify: (req: any, res, buf, encoding) => {
        // Store raw body for webhook routes
        if (req.originalUrl.includes('/payment/webhook/cashfree')) {
          req.rawBody = buf;
        }
      }
    })
  );

  app.enableCors();

  const configBuilder = new DocumentBuilder()
    .setTitle('UTRAV API')
    .setDescription('UTRAV API Documentation ')
    .addBearerAuth({ type: 'http', name: 'token', in: 'header' }, 'authorization')
  if (process.env.ENVIROMENT === 'local') {
    configBuilder.addServer(`http://localhost:${process.env.PORT}`, 'LOCALHOST');
  }
  configBuilder.addServer('https://api.utrav.in', 'DEVELOPMENT')
  configBuilder.addServer('https://api.utrav.in', 'PRODUCTION');

  const config = configBuilder
    .setVersion('1.0')
    .addTag('Apis')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document, {
    swaggerOptions: {
      persistAuthorization: true
    }
  });
  app
    .getHttpAdapter()
    .getInstance()
    .get('/api-json', (req, res) => {
      res.json(document);
    });
  Logger.log(`🚀 Application is running on: http://localhost:${process.env.PORT}`)
  console.log(`🚀 Application is running on: ${process.env.PORT}`)
  await app.listen(process.env.PORT);
}
bootstrap();



