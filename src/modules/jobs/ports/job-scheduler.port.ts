export interface IJobSchedulerPort {
  scheduleJob(jobCode: string, cronExpression: string): Promise<void>;
  triggerJobNow(jobCode: string, correlationId?: string): Promise<string>;
  getJobStatus(executionId: string): Promise<unknown>;
}
