import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { ThrottlerModule } from '@nestjs/throttler'
import { ScheduleModule } from '@nestjs/schedule'
import { AssistantModule } from './modules/assistant/assistant.module'
import { SaleModule } from './modules/sale/sale.module'
import { CheckoutModule } from './modules/checkout/checkout.module'
import { ClientIpThrottlerGuard } from './common/client-ip-throttler.guard'
import { OpeningModule } from './modules/opening/opening.module'
import { LessonModule } from './modules/lesson/lesson.module'
import { ProgressModule } from './modules/progress/progress.module'
import { IngestorModule } from './modules/ingestor/ingestor.module'
import { AuthModule } from './modules/auth/auth.module'
import { PuzzleModule } from './modules/puzzle/puzzle.module'
import { HealthModule } from './modules/health/health.module'
import { DiagnosisModule } from './modules/diagnosis/diagnosis.module'
import { AccessModule } from './modules/access/access.module'
import { CourseModule } from './modules/course/course.module'
import { CourseRequestModule } from './modules/course-request/course-request.module'
import { MetricsModule } from './modules/metrics/metrics.module'
import { RemindersModule } from './modules/reminders/reminders.module'
import { SparringModule } from './modules/sparring/sparring.module'
import { MistakesModule } from './modules/mistakes/mistakes.module'
import { RepertoireModule } from './modules/repertoire/repertoire.module'
import { SafetyModule } from './modules/safety/safety.module'
import { CoordinatesModule } from './modules/coordinates/coordinates.module'
import { AccountModule } from './modules/account/account.module'
import { RetentionModule } from './modules/retention/retention.module'
import { AppErrorModule } from './modules/app-error/app-error.module'
import { TrailModule } from './modules/trail/trail.module'
import { PrismaModule } from './infrastructure/prisma.module'
import { areErrorAlertsEnabled, getHotmartWebhookToken, getKiwifyWebhookToken, getStripeAccount, isDataCleanupEnabled, isStudyReminderSchedulerEnabled } from './common/env'

@Module({
  imports: [
    // Baseline limit for every route; the expensive/abusable ones tighten it with
    // @Throttle on the handler (auth) or skip it entirely where a burst is legitimate.
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    // Only where the study reminder, the cleanup, the sales or the error alerts run: without it no cron timer exists,
    // so development and the test suite (which boots the app in every file) never schedule anything.
    ...(isStudyReminderSchedulerEnabled() || isDataCleanupEnabled() || getHotmartWebhookToken() || getKiwifyWebhookToken() || getStripeAccount() || areErrorAlertsEnabled() ? [ScheduleModule.forRoot()] : []),
    PrismaModule,
    OpeningModule,
    LessonModule,
    ProgressModule,
    IngestorModule,
    AuthModule,
    PuzzleModule,
    HealthModule,
    DiagnosisModule,
    AccessModule,
    CourseModule,
    CourseRequestModule,
    MetricsModule,
    RemindersModule,
    SparringModule,
    MistakesModule,
    RepertoireModule,
    SafetyModule,
    CoordinatesModule,
    TrailModule,
    AccountModule,
    RetentionModule,
    SaleModule,
    CheckoutModule,
    AssistantModule,
    AppErrorModule,
  ],
  // Counts per visitor, not per web server: see ClientIpThrottlerGuard.
  providers: [{ provide: APP_GUARD, useClass: ClientIpThrottlerGuard }],
})
export class AppModule {}
