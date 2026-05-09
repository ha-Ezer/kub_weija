import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job } from 'bullmq';
import { Resend } from 'resend';
import { QUEUE_NAMES } from '../jobs.constants';

export interface EmailJobData {
  to: string;
  subject: string;
  html: string;
  from?: string;
}

@Processor(QUEUE_NAMES.EMAIL)
export class EmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailProcessor.name);
  private readonly resend: Resend | null;
  private readonly fromEmail: string;

  constructor(private config: ConfigService) {
    super();
    const key = this.config.get<string>('RESEND_API_KEY')?.trim();
    this.resend = key ? new Resend(key) : null;
    this.fromEmail = this.config.get<string>('FROM_EMAIL', 'onboarding@resend.dev');
  }

  async process(job: Job<EmailJobData>): Promise<{ success: boolean; skipped?: boolean }> {
    this.logger.log(`Processing email job ${job.id} to ${job.data.to}`);

    if (!this.resend) {
      this.logger.warn('Resend not configured; skipping email job');
      return { success: true, skipped: true };
    }

    try {
      const result = await this.resend.emails.send({
        from: job.data.from || this.fromEmail,
        to: job.data.to,
        subject: job.data.subject,
        html: job.data.html,
      });

      this.logger.log(`Email sent: ${result.data?.id}`);
      return { success: true };
    } catch (error) {
      this.logger.error(`Failed to send email to ${job.data.to}`, error);
      throw error;
    }
  }
}
