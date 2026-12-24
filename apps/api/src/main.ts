import 'dotenv/config'
import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { AppModule } from './app.module'
import { APP_OPTIONS, configureApp } from './common/configure-app'
import { requireEnv } from './common/env'

async function bootstrap() {
  // Fail before opening the port if a required secret is missing in production, so a
  // misconfigured deploy crashes loudly instead of running with insecure defaults.
  requireEnv('SESSION_SECRET', 'chess-dev-secret')
  requireEnv('DATABASE_URL', '')

  const app = await NestFactory.create<NestExpressApplication>(AppModule, APP_OPTIONS)

  configureApp(app)
  // A deploy stops this process with SIGTERM: finish what is being answered, then let go of the
  // database connections instead of leaving them open until it notices.
  app.enableShutdownHooks()

  const config = new DocumentBuilder()
    .setTitle('Chess Openings API')
    .setDescription('REST API para o sistema de aprendizado de aberturas de xadrez com repetição espaçada (SM-2).')
    .setVersion('1.0')
    .addBearerAuth()
    .build()

  const document = SwaggerModule.createDocument(app, config)
  SwaggerModule.setup('docs', app, document)

  const port = process.env.PORT ?? 3001
  await app.listen(port)
  console.log(`API running on http://localhost:${port}/api`)
  console.log(`Swagger docs: http://localhost:${port}/docs`)
}

bootstrap()
